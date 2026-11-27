import { cbcr, hexToRgb, keyRange } from './chroma';
import type { CameraEffect, EffectMode } from './effect';

/**
 * Draws a camera frame with its effect, on the GPU (WebGL2), into its own canvas. The output is
 * premultiplied alpha: cut-out modes are see-through where the background was, so anything
 * drawing the canvas (2D drawImage, later the compositor) gets the person over what's behind.
 */

const VERTEX = `#version 300 es
in vec2 pos;
out vec2 uv;
void main() {
  // Texture rows start at the top; clip space starts at the bottom.
  uv = vec2(pos.x * 0.5 + 0.5, 0.5 - pos.y * 0.5);
  gl_Position = vec4(pos, 0.0, 1.0);
}`;

// Mirrors chroma.ts (cbcr, keyRange, chromaAlpha, despill) per pixel.
const FRAGMENT = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 color;
uniform sampler2D frame;
uniform sampler2D mask;
uniform int mode;          // 0 none, 1 blur, 2 remove, 3 chroma
uniform vec2 edge;         // mask smoothstep range
uniform float blurLod;
uniform vec2 texel;        // 1 / frame size
uniform vec2 keyCbCr;
uniform vec2 keyRange;
uniform float spill;
uniform vec2 maskTexel;    // 1 / mask size

// How different a colour may be and still count as the same side of the edge (RGB distance).
const float SIGMA_C = 0.12;

/*
 * The person's mask at this pixel, its edge snapped to the picture's own edges. The model's mask
 * is small (256 × 144), so stretched to the camera's size its edge is soft and blocky. Near the
 * edge, the mask is averaged over its neighbours, each weighted by how alike its colour in the
 * picture is to this pixel's (a joint bilateral upsample): a shoulder against a wall gets a clean
 * line where the colours change. Clearly person or clearly background (most of the picture) is
 * left as it is, so the cost is only along the edge.
 */
float personMask(vec2 at, vec3 c) {
  float coarse = textureLod(mask, at, 0.0).r;
  if (coarse < 0.03 || coarse > 0.97) return coarse;
  float sum = 0.0;
  float wsum = 0.0;
  for (int x = -2; x <= 2; x++)
    for (int y = -2; y <= 2; y++) {
      vec2 o = vec2(float(x), float(y));
      vec2 p = at + o * maskTexel;
      vec3 d = textureLod(frame, p, 0.0).rgb - c;
      float w = exp(-dot(d, d) / (2.0 * SIGMA_C * SIGMA_C) - dot(o, o) / 4.5);
      sum += textureLod(mask, p, 0.0).r * w;
      wsum += w;
    }
  return sum / max(wsum, 1e-5);
}

vec2 toCbCr(vec3 c) {
  return vec2(-0.168736 * c.r - 0.331264 * c.g + 0.5 * c.b,
               0.5 * c.r - 0.418688 * c.g - 0.081312 * c.b);
}

vec3 blurred(vec2 at) {
  // Nine taps on a small mip level: a soft blur for a few texture reads.
  vec2 step = texel * exp2(blurLod) * 1.5;
  vec3 sum = vec3(0.0);
  for (int x = -1; x <= 1; x++)
    for (int y = -1; y <= 1; y++)
      sum += textureLod(frame, at + vec2(float(x), float(y)) * step, blurLod).rgb;
  return sum / 9.0;
}

void main() {
  vec4 c = texture(frame, uv);
  if (mode == 3) {
    vec2 px = toCbCr(c.rgb);
    float a = smoothstep(keyRange.x, keyRange.y, distance(px, keyCbCr));
    float y = dot(c.rgb, vec3(0.299, 0.587, 0.114));
    vec2 dir = normalize(keyCbCr + 1e-6);
    px -= dir * max(0.0, dot(px, dir)) * spill;
    vec3 rgb = clamp(vec3(y + 1.402 * px.y, y - 0.344136 * px.x - 0.714136 * px.y, y + 1.772 * px.x), 0.0, 1.0);
    color = vec4(rgb * a, a);
    return;
  }
  if (mode == 0) { color = vec4(c.rgb, 1.0); return; }
  float m = smoothstep(edge.x, edge.y, personMask(uv, c.rgb));
  if (mode == 2) { color = vec4(c.rgb * m, m); return; }
  color = vec4(mix(blurred(uv), c.rgb, m), 1.0);
}`;

const MODE: Record<EffectMode, number> = { none: 0, blur: 1, remove: 2, chroma: 3 };

export interface Mask {
  data: Uint8Array;
  width: number;
  height: number;
}

export class EffectRenderer {
  readonly canvas = document.createElement('canvas');
  /** The GPU context was taken back; nothing more can be drawn. */
  lost = false;
  onLost: (() => void) | null = null;
  private readonly gl: WebGL2RenderingContext;
  private readonly frameTex: WebGLTexture;
  private readonly maskTex: WebGLTexture;
  private readonly u: Record<string, WebGLUniformLocation | null>;

  constructor() {
    const gl = this.canvas.getContext('webgl2', {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      // Views copy the canvas when they're told a frame is ready, sometimes a moment later.
      preserveDrawingBuffer: true,
    });
    if (!gl) throw new Error('WebGL2 unavailable');
    this.gl = gl;
    // The browser may take a GPU context back (it keeps only so many per page): say so, so the
    // camera falls back to its plain picture instead of freezing.
    this.canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.lost = true;
      this.onLost?.();
    });
    const program = link(gl, VERTEX, FRAGMENT);
    gl.useProgram(program);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const pos = gl.getAttribLocation(program, 'pos');
    gl.enableVertexAttribArray(pos);
    gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 0, 0);

    this.u = Object.fromEntries(
      [
        'frame',
        'mask',
        'mode',
        'edge',
        'blurLod',
        'texel',
        'keyCbCr',
        'keyRange',
        'spill',
        'maskTexel',
      ].map((n) => [n, gl.getUniformLocation(program, n)]),
    );
    this.frameTex = texture(gl, gl.LINEAR_MIPMAP_LINEAR);
    this.maskTex = texture(gl, gl.LINEAR);
    gl.uniform1i(this.u.frame ?? null, 0);
    gl.uniform1i(this.u.mask ?? null, 1);
  }

  draw(video: HTMLVideoElement, effect: CameraEffect, mask: Mask | null): void {
    if (this.lost) return;
    const { gl, u } = this;
    const w = video.videoWidth;
    const h = video.videoHeight;
    if (!w || !h) return;
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    gl.viewport(0, 0, w, h);
    // Without a mask yet (the model is loading), blur and remove show the camera as it is.
    const mode =
      (effect.mode === 'blur' || effect.mode === 'remove') && !mask ? 'none' : effect.mode;

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.frameTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video);
    if (mode === 'blur') gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(
      gl.TEXTURE_2D,
      gl.TEXTURE_MIN_FILTER,
      mode === 'blur' ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR,
    );

    if (mask) {
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this.maskTex);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.R8,
        mask.width,
        mask.height,
        0,
        gl.RED,
        gl.UNSIGNED_BYTE,
        mask.data,
      );
      gl.uniform2f(u.maskTexel ?? null, 1 / mask.width, 1 / mask.height);
    }

    const softness = 0.05 + effect.edge * 0.4;
    gl.uniform1i(u.mode ?? null, MODE[mode]);
    gl.uniform2f(u.edge ?? null, 0.5 - softness / 2, 0.5 + softness / 2);
    gl.uniform1f(u.blurLod ?? null, 1.5 + effect.blur * 3.5);
    gl.uniform2f(u.texel ?? null, 1 / w, 1 / h);
    const [kb, kr] = cbcr(hexToRgb(effect.key));
    gl.uniform2f(u.keyCbCr ?? null, kb, kr);
    const [lo, hi] = keyRange(effect.similarity, effect.smoothness);
    gl.uniform2f(u.keyRange ?? null, lo, hi);
    gl.uniform1f(u.spill ?? null, effect.spill);

    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  dispose(): void {
    // Losing the context on purpose isn't a failure: without this, its 'webglcontextlost' event
    // reported one, and the camera's effect stayed off for the rest of the session.
    this.onLost = null;
    this.lost = true;
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}

function texture(gl: WebGL2RenderingContext, minFilter: number): WebGLTexture {
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, minFilter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return t;
}

function link(gl: WebGL2RenderingContext, vs: string, fs: string): WebGLProgram {
  const compile = (type: number, src: string): WebGLShader => {
    const s = gl.createShader(type);
    if (!s) throw new Error('shader');
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS))
      throw new Error(gl.getShaderInfoLog(s) ?? 'shader compile failed');
    return s;
  };
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl.VERTEX_SHADER, vs));
  gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS))
    throw new Error(gl.getProgramInfoLog(p) ?? 'program link failed');
  return p;
}
