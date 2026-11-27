import { app, BrowserWindow, screen } from 'electron';
import { secureWebPreferences } from './security/hardening';

/** The splash's size, and the studio's own background (no flash between them). */
const WIDTH = 480;
const HEIGHT = 300;
const BACKGROUND = '#0b0b0c';

/** Onda's app icon (build/icon.svg), cropped to its tile. */
const ICON = `<svg viewBox="100 100 824 824" aria-hidden="true">
  <rect x="100" y="100" width="824" height="824" rx="186" fill="#111113"/>
  <rect x="100.5" y="100.5" width="823" height="823" rx="185.5" fill="none" stroke="#FFFFFF" stroke-opacity="0.08"/>
  <g transform="translate(-44 0)">
    <path d="M276 512 A 116 116 0 0 1 508 512 A 116 116 0 0 0 740 512" fill="none" stroke="#F2F2F4" stroke-width="64" stroke-linecap="round"/>
    <circle cx="840" cy="512" r="40" fill="#E5484D"/>
  </g>
</svg>`;

/**
 * The splash's page: the app icon, the name and what it is, exactly in the middle; "Starting"
 * and the version along the bottom, over a quiet progress line. Flat colours, no glow, glass or
 * gradients (the studio's look). Plain HTML and CSS, no script, loaded from a data: URL so it
 * shows before anything else is ready.
 */
export function splashHtml(version: string): string {
  const v = version.replace(/[^\w.+-]/g, '');
  return `<!doctype html>
<html><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<title>Onda</title>
<style>
  *{box-sizing:border-box}
  html,body{margin:0;height:100%;overflow:hidden;background:${BACKGROUND};color:#f2f2f4;
    font-family:-apple-system,BlinkMacSystemFont,'SF Pro Display','Segoe UI Variable Display','Segoe UI',system-ui,sans-serif;
    -webkit-font-smoothing:antialiased;-webkit-user-select:none;user-select:none;cursor:default}
  body{-webkit-app-region:drag;box-shadow:inset 0 0 0 1px rgba(255,255,255,.06)}
  main{position:fixed;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;
    animation:in .32s ease-out both}
  svg{display:block;width:72px;height:72px}
  h1{margin:20px 0 0;font-size:24px;line-height:1;font-weight:600;letter-spacing:-.015em}
  p{margin:8px 0 0;font-size:12.5px;color:rgba(242,242,244,.5)}
  footer{position:fixed;left:20px;right:20px;bottom:16px;display:flex;justify-content:space-between;
    font-size:11px;color:rgba(242,242,244,.34);font-variant-numeric:tabular-nums}
  .bar{position:fixed;left:0;right:0;bottom:0;height:2px;overflow:hidden}
  .bar i{position:absolute;top:0;bottom:0;width:28%;background:rgba(242,242,244,.4);
    animation:slide 1.6s cubic-bezier(.45,0,.25,1) infinite}
  @keyframes in{from{opacity:0}to{opacity:1}}
  @keyframes slide{from{transform:translateX(-100%)}to{transform:translateX(360%)}}
  @media (prefers-reduced-motion:reduce){*{animation:none!important}}
</style></head>
<body>
  <main>${ICON}<h1>Onda</h1><p>Live streaming studio</p></main>
  <footer><span>Starting…</span><span>${v ? `Version ${v}` : ''}</span></footer>
  <div class="bar"><i></i></div>
</body></html>`;
}

/**
 * Where the splash goes: the middle of the screen the pointer is on (where the person is
 * looking), placed explicitly rather than left to the window manager.
 */
function middleOfActiveScreen(): { x: number; y: number } {
  const area = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea;
  return {
    x: Math.round(area.x + (area.width - WIDTH) / 2),
    y: Math.round(area.y + (area.height - HEIGHT) / 2),
  };
}

/**
 * A small window while Onda starts; it closes once the studio is on screen.
 */
export function showSplash(): { closeWhenShown: (main: BrowserWindow) => void } {
  const win = new BrowserWindow({
    ...middleOfActiveScreen(),
    width: WIDTH,
    height: HEIGHT,
    frame: false,
    resizable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    show: false,
    title: 'Onda',
    backgroundColor: BACKGROUND,
    roundedCorners: true,
    webPreferences: secureWebPreferences(null, { javascript: false }),
  });
  win.once('ready-to-show', () => {
    if (!win.isDestroyed()) win.show();
  });
  void win
    .loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(splashHtml(app.getVersion()))}`)
    .catch(() => undefined);
  const close = (): void => {
    if (!win.isDestroyed()) win.destroy();
  };
  return {
    // Closed only after the studio shows: with no window open, the app would quit.
    closeWhenShown: (main) => {
      if (main.isVisible()) return close();
      main.once('show', close);
      main.once('closed', close);
    },
  };
}
