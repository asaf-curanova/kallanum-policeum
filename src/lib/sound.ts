/**
 * All sound effects are synthesised with the Web Audio API, so the game needs no
 * audio files and the sounds work offline.
 */
let ctx: AudioContext | null = null;
let enabled = true;

export function setSoundEnabled(on: boolean) {
  enabled = on;
}

function ac(): AudioContext | null {
  if (!enabled) return null;
  try {
    if (!ctx) {
      const C = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!C) return null;
      ctx = new C();
    }
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function noiseBuffer(c: AudioContext, seconds: number): AudioBuffer {
  const buf = c.createBuffer(1, Math.floor(c.sampleRate * seconds), c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return buf;
}

function noise(c: AudioContext, at: number, dur: number, freq: number, q: number, gain: number, type: BiquadFilterType = 'bandpass') {
  const src = c.createBufferSource();
  src.buffer = noiseBuffer(c, dur);
  const f = c.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + Math.min(0.02, dur / 3));
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  src.connect(f).connect(g).connect(c.destination);
  src.start(at);
  src.stop(at + dur + 0.02);
}

function tone(c: AudioContext, at: number, dur: number, freq: number, gain: number, type: OscillatorType = 'triangle', endFreq?: number) {
  const o = c.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(freq, at);
  if (endFreq) o.frequency.exponentialRampToValueAtTime(endFreq, at + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g).connect(c.destination);
  o.start(at);
  o.stop(at + dur + 0.02);
}

export const sfx = {
  tap() {
    const c = ac(); if (!c) return;
    tone(c, c.currentTime, 0.06, 660, 0.05, 'sine');
  },
  /** Crinkly paper rustle: several short filtered noise bursts. */
  paper() {
    const c = ac(); if (!c) return;
    const t = c.currentTime;
    for (let i = 0; i < 5; i++) noise(c, t + i * 0.045 + Math.random() * 0.02, 0.06 + Math.random() * 0.05, 2500 + Math.random() * 3000, 0.8, 0.18);
  },
  /** Paper unfolding: a longer swish followed by a crisp snap. */
  unfold() {
    const c = ac(); if (!c) return;
    const t = c.currentTime;
    noise(c, t, 0.28, 1800, 0.6, 0.16);
    noise(c, t + 0.22, 0.05, 4200, 1.2, 0.25);
  },
  flip() {
    const c = ac(); if (!c) return;
    noise(c, c.currentTime, 0.09, 3000, 1, 0.2);
  },
  reveal() {
    const c = ac(); if (!c) return;
    const t = c.currentTime + 0.05;
    [523.25, 659.25, 783.99].forEach((f, i) => tone(c, t + i * 0.08, 0.5, f, 0.08, 'triangle'));
  },
  hide() {
    const c = ac(); if (!c) return;
    noise(c, c.currentTime, 0.15, 1500, 0.8, 0.14);
    tone(c, c.currentTime, 0.12, 440, 0.04, 'sine', 300);
  },
  /** Suspense drum roll with a rising tension tone (~2s). */
  suspense() {
    const c = ac(); if (!c) return;
    const t = c.currentTime;
    for (let i = 0; i < 28; i++) noise(c, t + i * 0.07, 0.08, 180 + i * 4, 1.5, 0.12 + i * 0.006, 'lowpass');
    tone(c, t, 2, 110, 0.05, 'sawtooth', 220);
  },
  correct() {
    const c = ac(); if (!c) return;
    const t = c.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(c, t + i * 0.11, 0.45, f, 0.1, 'triangle'));
  },
  wrong() {
    const c = ac(); if (!c) return;
    const t = c.currentTime;
    [392, 349.23, 311.13, 233.08].forEach((f, i) => tone(c, t + i * 0.16, 0.38, f, 0.09, 'sawtooth'));
  },
  celebrate() {
    const c = ac(); if (!c) return;
    const t = c.currentTime;
    const notes = [523.25, 523.25, 659.25, 783.99, 659.25, 783.99, 1046.5];
    const times = [0, 0.14, 0.28, 0.42, 0.62, 0.76, 0.95];
    notes.forEach((f, i) => tone(c, t + times[i], i === notes.length - 1 ? 0.9 : 0.2, f, 0.1, 'square'));
    for (let i = 0; i < 6; i++) noise(c, t + 1 + i * 0.09, 0.2, 6000, 0.5, 0.08, 'highpass');
  },
};

export function vibrate(pattern: number | number[], on: boolean) {
  if (!on) return;
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* unsupported */
  }
}
