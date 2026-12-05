/**
 * A noise gate: below the threshold the sound closes off (fast to open, a 150 ms hold, then a
 * gentle 150 ms close), with 6 dB of hysteresis so it doesn't chatter at the edge.
 * `threshold` is in dBFS; -100 (or lower) lets everything through.
 */
class OndaGate extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      {
        name: 'threshold',
        defaultValue: -100,
        minValue: -100,
        maxValue: 0,
        automationRate: 'k-rate',
      },
    ];
  }

  constructor() {
    super();
    this.env = 0;
    this.gain = 1;
    this.target = 1;
    this.held = 0;
    this.envFall = Math.exp(-1 / (0.05 * sampleRate));
    this.openRate = 1 - Math.exp(-1 / (0.002 * sampleRate));
    this.closeRate = 1 - Math.exp(-1 / (0.15 * sampleRate));
    this.holdSamples = Math.round(0.15 * sampleRate);
    // The strip was disposed: stop (a processor that keeps returning true is never freed, so
    // every rebuilt strip used to leave its gate running on the audio thread).
    this.done = false;
    this.port.onmessage = (e) => {
      if (e.data && e.data.dispose) this.done = true;
    };
  }

  process(inputs, outputs, parameters) {
    if (this.done) return false;
    const input = inputs[0];
    const output = outputs[0];
    if (!input || input.length === 0) return true;
    const threshold = parameters.threshold[0];
    const n = input[0].length;
    if (threshold <= -100) {
      for (let c = 0; c < output.length; c++) output[c].set(input[c] || input[0]);
      this.gain = 1;
      this.target = 1;
      return true;
    }
    const open = Math.pow(10, threshold / 20);
    const close = open * 0.5;
    for (let i = 0; i < n; i++) {
      let peak = 0;
      for (let c = 0; c < input.length; c++) {
        const v = Math.abs(input[c][i]);
        if (v > peak) peak = v;
      }
      this.env = peak > this.env ? peak : this.env * this.envFall;
      if (this.env >= open) {
        this.target = 1;
        this.held = this.holdSamples;
      } else if (this.held > 0) {
        this.held--;
      } else if (this.env < close) {
        this.target = 0;
      }
      this.gain +=
        (this.target - this.gain) * (this.target > this.gain ? this.openRate : this.closeRate);
      for (let c = 0; c < output.length; c++) output[c][i] = (input[c] || input[0])[i] * this.gain;
    }
    return true;
  }
}

registerProcessor('onda-gate', OndaGate);
