/**
 * All sound effects are synthesised with the Web Audio API, so the game needs no
 * audio files and the sounds work offline.
 */
import type { IconKey, RoleKind } from '../game/types';

let ctx: AudioContext | null = null;
let out: AudioNode | null = null;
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
      // A gentle limiter so layered effects never clip.
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.ratio.value = 6;
      const master = ctx.createGain();
      master.gain.value = 0.9;
      master.connect(comp).connect(ctx.destination);
      out = master;
    }
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

const noiseCache = new Map<number, AudioBuffer>();
function noiseBuffer(c: AudioContext, seconds: number): AudioBuffer {
  const len = Math.max(1, Math.floor(c.sampleRate * seconds));
  const hit = noiseCache.get(len);
  if (hit) return hit;
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  if (noiseCache.size < 40) noiseCache.set(len, buf);
  return buf;
}

function noise(
  c: AudioContext,
  at: number,
  dur: number,
  freq: number,
  q: number,
  gain: number,
  type: BiquadFilterType = 'bandpass',
  endFreq?: number,
) {
  const src = c.createBufferSource();
  src.buffer = noiseBuffer(c, Math.round(dur * 50) / 50 + 0.02);
  const f = c.createBiquadFilter();
  f.type = type;
  f.frequency.setValueAtTime(freq, at);
  if (endFreq) f.frequency.exponentialRampToValueAtTime(endFreq, at + dur);
  f.Q.value = q;
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + Math.min(0.02, dur / 3));
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  src.connect(f).connect(g).connect(out!);
  src.start(at);
  src.stop(at + dur + 0.02);
}

function tone(
  c: AudioContext,
  at: number,
  dur: number,
  freq: number,
  gain: number,
  type: OscillatorType = 'triangle',
  endFreq?: number,
  attack = 0.015,
) {
  const o = c.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(freq, at);
  if (endFreq) o.frequency.exponentialRampToValueAtTime(endFreq, at + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g).connect(out!);
  o.start(at);
  o.stop(at + dur + 0.02);
}

/** A tone with vibrato, for whistles. */
function wobble(c: AudioContext, at: number, dur: number, freq: number, depth: number, rate: number, gain: number) {
  const o = c.createOscillator();
  o.type = 'sine';
  o.frequency.setValueAtTime(freq, at);
  const lfo = c.createOscillator();
  lfo.frequency.value = rate;
  const lg = c.createGain();
  lg.gain.value = depth;
  lfo.connect(lg).connect(o.frequency);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + 0.03);
  g.gain.setValueAtTime(gain, at + Math.max(0.04, dur - 0.08));
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g).connect(out!);
  o.start(at);
  lfo.start(at);
  o.stop(at + dur + 0.02);
  lfo.stop(at + dur + 0.02);
}

const kick = (c: AudioContext, at: number, gain = 0.5) => tone(c, at, 0.22, 150, gain, 'sine', 42, 0.004);
const snare = (c: AudioContext, at: number, gain = 0.22) => {
  noise(c, at, 0.12, 2200, 0.7, gain, 'bandpass');
  tone(c, at, 0.08, 220, gain * 0.5, 'triangle', 140, 0.003);
};
const bell = (c: AudioContext, at: number, f: number, gain = 0.09, dur = 0.7) => {
  tone(c, at, dur, f, gain, 'sine', undefined, 0.004);
  tone(c, at, dur * 0.5, f * 2.76, gain * 0.35, 'sine', undefined, 0.004);
};

/** Wrap an effect so it silently does nothing when sound is off or unsupported. */
const fx =
  <A extends unknown[]>(fn: (c: AudioContext, t: number, ...a: A) => void) =>
  (...a: A) => {
    const c = ac();
    if (!c || !out) return;
    try {
      fn(c, c.currentTime + 0.005, ...a);
    } catch {
      /* audio is best-effort */
    }
  };

const C5 = 523.25;
const E5 = 659.25;
const G5 = 783.99;
const A5 = 880;
const C6 = 1046.5;

export const sfx = {
  /* ---------- interface ---------- */
  tap: fx((c, t) => {
    tone(c, t, 0.07, 720, 0.06, 'sine', 520, 0.003);
    noise(c, t, 0.02, 3500, 1, 0.04);
  }),
  /** Screen-change swish. */
  nav: fx((c, t) => noise(c, t, 0.16, 900, 0.9, 0.07, 'bandpass', 3600)),
  select: fx((c, t) => {
    tone(c, t, 0.05, 880, 0.08, 'square', undefined, 0.002);
    tone(c, t + 0.05, 0.09, 1320, 0.06, 'triangle');
  }),
  add: fx((c, t) => tone(c, t, 0.13, 420, 0.09, 'sine', 900, 0.004)),
  remove: fx((c, t) => tone(c, t, 0.14, 700, 0.08, 'sine', 260, 0.004)),
  toggleOn: fx((c, t) => {
    tone(c, t, 0.07, 600, 0.07, 'sine');
    tone(c, t + 0.07, 0.1, 900, 0.07, 'sine');
  }),
  toggleOff: fx((c, t) => {
    tone(c, t, 0.07, 700, 0.06, 'sine');
    tone(c, t + 0.07, 0.1, 460, 0.06, 'sine');
  }),
  error: fx((c, t) => {
    tone(c, t, 0.12, 160, 0.09, 'sawtooth');
    tone(c, t + 0.14, 0.18, 130, 0.09, 'sawtooth');
  }),
  open: fx((c, t) => {
    tone(c, t, 0.1, 500, 0.05, 'triangle', 760);
    noise(c, t, 0.1, 2400, 0.8, 0.05);
  }),

  /* ---------- paper ---------- */
  /** Crinkly paper rustle: several short filtered noise bursts. */
  paper: fx((c, t) => {
    for (let i = 0; i < 5; i++) noise(c, t + i * 0.045 + Math.random() * 0.02, 0.06 + Math.random() * 0.05, 2500 + Math.random() * 3000, 0.8, 0.18);
  }),
  /** Chits rattling in cupped hands. */
  shuffle: fx((c, t) => {
    for (let i = 0; i < 9; i++) {
      const at = t + i * 0.05 + Math.random() * 0.02;
      noise(c, at, 0.05 + Math.random() * 0.04, 1800 + Math.random() * 4200, 1.2, 0.2);
      if (i % 3 === 0) tone(c, at, 0.04, 240 + Math.random() * 120, 0.05, 'triangle');
    }
  }),
  /** One chit thrown down on the table. */
  deal: fx((c, t) => {
    noise(c, t, 0.1, 5200, 0.7, 0.16, 'bandpass', 1400);
    tone(c, t + 0.08, 0.06, 190, 0.09, 'sine', 110, 0.003);
  }),
  /** Paper unfolding: a longer swish followed by a crisp snap. */
  unfold: fx((c, t) => {
    noise(c, t, 0.28, 1800, 0.6, 0.16);
    noise(c, t + 0.22, 0.05, 4200, 1.2, 0.25);
  }),
  flip: fx((c, t) => {
    noise(c, t, 0.09, 3000, 1, 0.2);
    tone(c, t + 0.05, 0.05, 520, 0.03, 'triangle');
  }),
  hide: fx((c, t) => {
    noise(c, t, 0.15, 1500, 0.8, 0.14);
    tone(c, t, 0.12, 440, 0.04, 'sine', 300);
  }),
  /** Countdown tick while a chit is about to auto-hide. */
  tick: fx((c, t, last?: boolean) => tone(c, t, 0.05, last ? 1500 : 1000, 0.07, 'square', undefined, 0.002)),

  /* ---------- character stings ---------- */
  /** A short signature tune for the character that was just revealed. */
  role: fx((c, t0, kind: RoleKind, icon?: IconKey) => {
    const t = t0 + 0.22;
    if (kind === 'police') {
      // two-tone siren
      for (let i = 0; i < 4; i++) tone(c, t + i * 0.2, 0.2, i % 2 ? 620 : 830, 0.08, 'square');
      return;
    }
    if (kind === 'thief') {
      // tip-toe bass walking down, then a sly slide up
      [196, 185, 174.6, 164.8].forEach((f, i) => tone(c, t + i * 0.16, 0.14, f, 0.16, 'triangle', undefined, 0.004));
      tone(c, t + 0.68, 0.3, 164.8, 0.12, 'sawtooth', 330);
      return;
    }
    switch (icon) {
      case 'crown':
      case 'gem': // royal fanfare
        [0, 0.13, 0.26, 0.39].forEach((d, i) => {
          const f = i === 3 ? G5 : C5;
          tone(c, t + d, i === 3 ? 0.7 : 0.12, f, 0.07, 'sawtooth');
          tone(c, t + d, i === 3 ? 0.7 : 0.12, f * 1.5, 0.04, 'square');
        });
        kick(c, t + 0.39, 0.3);
        break;
      case 'scroll':
      case 'feather': // courtly bells
        [E5, G5, C6, G5, C6 * 1.25].forEach((f, i) => bell(c, t + i * 0.1, f, 0.07));
        break;
      case 'swords': // march: rat-a-tat-tat, then a clash
        [0, 0.09, 0.18, 0.36].forEach((d) => snare(c, t + d, 0.2));
        noise(c, t + 0.5, 0.35, 6500, 4, 0.12);
        tone(c, t + 0.5, 0.3, 2100, 0.04, 'square');
        break;
      default: // friendly whistle
        tone(c, t, 0.14, A5, 0.09, 'sine');
        tone(c, t + 0.16, 0.26, C6 * 1.12, 0.09, 'sine', C6 * 1.26);
    }
  }),

  /* ---------- investigation ---------- */
  siren: fx((c, t) => {
    const o = c.createOscillator();
    o.type = 'sawtooth';
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.07, t + 0.05);
    g.gain.setValueAtTime(0.07, t + 1.3);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.5);
    for (let i = 0; i < 3; i++) {
      o.frequency.setValueAtTime(520, t + i * 0.5);
      o.frequency.linearRampToValueAtTime(960, t + i * 0.5 + 0.25);
      o.frequency.linearRampToValueAtTime(520, t + i * 0.5 + 0.5);
    }
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 2200;
    o.connect(f).connect(g).connect(out!);
    o.start(t);
    o.stop(t + 1.55);
  }),
  whistle: fx((c, t) => {
    wobble(c, t, 0.55, 2500, 260, 34, 0.1);
    noise(c, t, 0.55, 2600, 6, 0.06);
  }),
  /** Villain laugh: "ha-ha-ha-haa", falling. */
  laugh: fx((c, t) => {
    [330, 300, 270, 245, 215].forEach((f, i) => {
      const at = t + i * 0.15;
      tone(c, at, i === 4 ? 0.32 : 0.11, f * 1.25, 0.1, 'sawtooth', f, 0.01);
      noise(c, at, 0.1, 1100, 3, 0.07);
    });
  }),
  /** Ba-dum-tss. */
  drum: fx((c, t) => {
    snare(c, t, 0.24);
    kick(c, t + 0.16, 0.45);
    noise(c, t + 0.36, 0.55, 7500, 0.6, 0.16, 'highpass');
  }),
  gasp: fx((c, t) => {
    noise(c, t, 0.45, 700, 1.4, 0.2, 'bandpass', 2600);
    tone(c, t + 0.05, 0.4, 300, 0.05, 'sine', 620);
  }),
  /** Suspense: drum roll that gets louder over a quickening heartbeat (~2.2s). */
  suspense: fx((c, t) => {
    for (let i = 0; i < 30; i++) noise(c, t + i * 0.07, 0.08, 180 + i * 5, 1.5, 0.1 + i * 0.006, 'lowpass');
    tone(c, t, 2.1, 110, 0.05, 'sawtooth', 233);
    [0, 0.6, 1.1, 1.5, 1.8].forEach((d) => {
      kick(c, t + d, 0.45);
      kick(c, t + d + 0.13, 0.3);
    });
  }),
  /** Rubber stamp slammed on the verdict. */
  stamp: fx((c, t) => {
    tone(c, t, 0.2, 130, 0.6, 'sine', 45, 0.003);
    noise(c, t, 0.09, 900, 0.7, 0.3, 'lowpass');
  }),
  /** Handcuffs click shut, then a victory fanfare. */
  correct: fx((c, t) => {
    [0, 0.07, 0.14].forEach((d, i) => noise(c, t + d, 0.03, 5200 + i * 600, 5, 0.22));
    [C5, E5, G5, C6].forEach((f, i) => {
      tone(c, t + 0.28 + i * 0.11, i === 3 ? 0.7 : 0.3, f, 0.09, 'triangle');
      tone(c, t + 0.28 + i * 0.11, i === 3 ? 0.7 : 0.3, f / 2, 0.04, 'square');
    });
    bell(c, t + 0.61, C6 * 2, 0.05, 0.9);
  }),
  /** The thief runs off (whoosh) to a sad trombone. */
  wrong: fx((c, t) => {
    noise(c, t, 0.3, 500, 1, 0.18, 'bandpass', 4200);
    [311.13, 293.66, 277.18, 261.63].forEach((f, i) =>
      tone(c, t + 0.3 + i * 0.3, i === 3 ? 0.85 : 0.28, f, 0.09, 'sawtooth', i === 3 ? 196 : f * 0.944, 0.03),
    );
  }),

  /* ---------- scoring ---------- */
  coin: fx((c, t) => {
    tone(c, t, 0.08, 988, 0.07, 'square', undefined, 0.003);
    tone(c, t + 0.07, 0.35, 1319, 0.07, 'square', undefined, 0.003);
  }),
  count: fx((c, t) => tone(c, t, 0.03, 1250, 0.03, 'square', undefined, 0.002)),
  reveal: fx((c, t) => [C5, E5, G5].forEach((f, i) => tone(c, t + 0.05 + i * 0.08, 0.5, f, 0.08, 'triangle'))),
  /** A player joined / left an online room. */
  join: fx((c, t) => {
    bell(c, t, G5, 0.07, 0.3);
    bell(c, t + 0.1, C6, 0.07, 0.4);
  }),
  leave: fx((c, t) => {
    bell(c, t, C6, 0.06, 0.3);
    bell(c, t + 0.1, G5, 0.06, 0.4);
  }),
  celebrate: fx((c, t) => {
    const notes = [C5, C5, E5, G5, E5, G5, C6, G5, C6, C6 * 1.25, C6 * 1.5];
    const times = [0, 0.14, 0.28, 0.42, 0.62, 0.76, 0.95, 1.25, 1.39, 1.53, 1.72];
    notes.forEach((f, i) => {
      const long = i === 6 || i === notes.length - 1;
      tone(c, t + times[i], long ? 0.8 : 0.2, f, 0.08, 'square');
      tone(c, t + times[i], long ? 0.8 : 0.2, f / 2, 0.05, 'triangle');
    });
    [0, 0.42, 0.95, 1.72].forEach((d) => kick(c, t + d, 0.35));
    for (let i = 0; i < 10; i++) bell(c, t + 1.8 + i * 0.07, 1500 + Math.random() * 2500, 0.03, 0.4);
    for (let i = 0; i < 6; i++) noise(c, t + 1 + i * 0.09, 0.2, 6000, 0.5, 0.06, 'highpass');
  }),
};

export type SfxName = keyof typeof sfx;

export function vibrate(pattern: number | number[], on: boolean) {
  if (!on) return;
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* unsupported */
  }
}
