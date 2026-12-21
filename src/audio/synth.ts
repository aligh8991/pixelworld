import type { Mood, SoundName } from './plan';

// How every sound is made: from oscillators and filtered noise, in the browser, so the game has no sound files to load. Each sound is a few short notes or bursts of noise with a fast attack and a fall.
// Nothing here is saved, and nothing here touches the simulation. The planning of what is heard is in plan.ts, the playing in sound.ts.
export interface Bus {
  ctx: AudioContext;
  // four seconds of white noise, played from a random place for each burst
  noise: AudioBuffer;
}

export function makeNoise(ctx: AudioContext): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * 4);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  return buf;
}

// puts a sound to the left or right in the mix, where the browser can
function panned(b: Bus, dest: AudioNode, pan: number): AudioNode {
  if (pan === 0 || typeof b.ctx.createStereoPanner !== 'function') return dest;
  const node = b.ctx.createStereoPanner();
  node.pan.value = Math.max(-1, Math.min(1, pan));
  node.connect(dest);
  return node;
}

interface ToneOpts {
  type?: OscillatorType;
  f0: number;
  f1?: number;
  dur: number;
  gain: number;
  attack?: number;
}

function tone(b: Bus, dest: AudioNode, t: number, o: ToneOpts): void {
  const osc = b.ctx.createOscillator();
  const g = b.ctx.createGain();
  osc.type = o.type || 'sine';
  osc.frequency.setValueAtTime(o.f0, t);
  if (o.f1) osc.frequency.exponentialRampToValueAtTime(o.f1, t + o.dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(Math.max(0.0002, o.gain), t + (o.attack === undefined ? 0.005 : o.attack));
  g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
  osc.connect(g);
  g.connect(dest);
  osc.start(t);
  osc.stop(t + o.dur + 0.05);
}

interface NoiseOpts {
  filter: BiquadFilterType;
  f0: number;
  f1?: number;
  q?: number;
  dur: number;
  gain: number;
  attack?: number;
}

function noise(b: Bus, dest: AudioNode, t: number, o: NoiseOpts): void {
  const src = b.ctx.createBufferSource();
  src.buffer = b.noise;
  src.loop = true;
  const f = b.ctx.createBiquadFilter();
  f.type = o.filter;
  f.frequency.setValueAtTime(o.f0, t);
  if (o.f1) f.frequency.exponentialRampToValueAtTime(o.f1, t + o.dur);
  f.Q.value = o.q === undefined ? 0.7 : o.q;
  const g = b.ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(Math.max(0.0002, o.gain), t + (o.attack === undefined ? 0.004 : o.attack));
  g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
  src.connect(f);
  f.connect(g);
  g.connect(dest);
  src.start(t, Math.random() * 2);
  src.stop(t + o.dur + 0.05);
}

// Plays one sound at time t (in seconds on the clock of the context), at this volume (0 to 1) and place in the mix (-1 to 1). Returns how many seconds it lasts.
export function playSound(b: Bus, dest: AudioNode, name: SoundName, t: number, gain: number, pan: number): number {
  const d = panned(b, dest, pan);
  const v = Math.max(0, Math.min(1, gain));
  switch (name) {
    case 'death':
      tone(b, d, t, { f0: 170, f1: 55, dur: 0.24, gain: 0.5 * v });
      noise(b, d, t, { filter: 'lowpass', f0: 500, f1: 150, dur: 0.14, gain: 0.35 * v });
      return 0.3;
    case 'deathSoft':
      tone(b, d, t, { type: 'triangle', f0: 330, f1: 200, dur: 0.4, gain: 0.22 * v, attack: 0.02 });
      return 0.45;
    case 'animal':
      tone(b, d, t, { type: 'triangle', f0: 720, f1: 520, dur: 0.12, gain: 0.2 * v });
      tone(b, d, t + 0.12, { type: 'triangle', f0: 640, f1: 430, dur: 0.1, gain: 0.16 * v });
      return 0.3;
    case 'arrow':
      noise(b, d, t, { filter: 'bandpass', f0: 1400, f1: 3800, q: 1.2, dur: 0.2, gain: 0.3 * v, attack: 0.03 });
      return 0.3;
    case 'collapse':
      noise(b, d, t, { filter: 'lowpass', f0: 600, f1: 110, dur: 0.95, gain: 0.8 * v, attack: 0.02 });
      tone(b, d, t, { f0: 85, f1: 38, dur: 0.8, gain: 0.55 * v });
      return 1;
    case 'strike':
      noise(b, d, t, { filter: 'bandpass', f0: 900, q: 1, dur: 0.09, gain: 0.5 * v });
      tone(b, d, t, { type: 'square', f0: 230, f1: 110, dur: 0.1, gain: 0.2 * v });
      return 0.15;
    case 'crown':
      tone(b, d, t, { type: 'triangle', f0: 523, dur: 0.5, gain: 0.26 * v, attack: 0.01 });
      tone(b, d, t + 0.13, { type: 'triangle', f0: 659, dur: 0.5, gain: 0.26 * v, attack: 0.01 });
      tone(b, d, t + 0.26, { type: 'triangle', f0: 784, dur: 0.9, gain: 0.3 * v, attack: 0.01 });
      tone(b, d, t + 0.26, { type: 'sine', f0: 1047, dur: 0.9, gain: 0.12 * v, attack: 0.01 });
      return 1.3;
    case 'meteorFall':
      tone(b, d, t, { type: 'sawtooth', f0: 1500, f1: 180, dur: 0.85, gain: 0.12 * v, attack: 0.05 });
      noise(b, d, t, { filter: 'highpass', f0: 800, f1: 3000, dur: 0.8, gain: 0.12 * v, attack: 0.2 });
      return 0.95;
    case 'meteorHit':
      noise(b, d, t, { filter: 'lowpass', f0: 1000, f1: 60, dur: 1.7, gain: 1 * v, attack: 0.01 });
      tone(b, d, t, { f0: 75, f1: 28, dur: 1.5, gain: 0.9 * v });
      return 1.8;
    case 'quake':
      noise(b, d, t, { filter: 'lowpass', f0: 170, f1: 80, dur: 3.4, gain: 0.8 * v, attack: 0.3 });
      tone(b, d, t, { f0: 48, f1: 36, dur: 3.2, gain: 0.55 * v, attack: 0.3 });
      return 3.5;
    case 'thunder':
      noise(b, d, t, { filter: 'highpass', f0: 3000, dur: 0.07, gain: 0.5 * v });
      noise(b, d, t + 0.05, { filter: 'lowpass', f0: 420, f1: 70, dur: 2.2, gain: 0.8 * v, attack: 0.08 });
      return 2.4;
    case 'click':
      tone(b, d, t, { type: 'square', f0: 900, f1: 600, dur: 0.035, gain: 0.07 * v });
      return 0.06;
    case 'horn':
      tone(b, d, t, { type: 'sawtooth', f0: 196, dur: 0.9, gain: 0.16 * v, attack: 0.08 });
      tone(b, d, t + 0.45, { type: 'sawtooth', f0: 147, dur: 1.1, gain: 0.18 * v, attack: 0.08 });
      return 1.6;
    case 'peace':
      tone(b, d, t, { type: 'triangle', f0: 659, dur: 0.6, gain: 0.2 * v, attack: 0.02 });
      tone(b, d, t + 0.2, { type: 'triangle', f0: 784, dur: 0.8, gain: 0.2 * v, attack: 0.02 });
      return 1.1;
    case 'found':
      tone(b, d, t, { type: 'triangle', f0: 523, dur: 0.35, gain: 0.2 * v, attack: 0.01 });
      tone(b, d, t + 0.12, { type: 'triangle', f0: 659, dur: 0.35, gain: 0.2 * v, attack: 0.01 });
      tone(b, d, t + 0.24, { type: 'triangle', f0: 880, dur: 0.6, gain: 0.22 * v, attack: 0.01 });
      return 0.9;
    case 'stage':
      tone(b, d, t, { type: 'triangle', f0: 392, dur: 0.4, gain: 0.22 * v, attack: 0.01 });
      tone(b, d, t + 0.18, { type: 'triangle', f0: 523, dur: 0.4, gain: 0.22 * v, attack: 0.01 });
      tone(b, d, t + 0.36, { type: 'triangle', f0: 659, dur: 0.8, gain: 0.24 * v, attack: 0.01 });
      return 1.2;
    case 'rebel':
      tone(b, d, t, { f0: 95, f1: 48, dur: 0.3, gain: 0.5 * v });
      tone(b, d, t + 0.28, { f0: 95, f1: 48, dur: 0.3, gain: 0.5 * v });
      noise(b, d, t, { filter: 'lowpass', f0: 400, dur: 0.12, gain: 0.25 * v });
      return 0.7;
    case 'alliance':
      tone(b, d, t, { type: 'sine', f0: 440, dur: 0.7, gain: 0.2 * v, attack: 0.02 });
      tone(b, d, t + 0.15, { type: 'sine', f0: 660, dur: 0.8, gain: 0.2 * v, attack: 0.02 });
      return 1;
    case 'discovery':
      tone(b, d, t, { type: 'sine', f0: 1047, dur: 0.3, gain: 0.14 * v, attack: 0.01 });
      tone(b, d, t + 0.09, { type: 'sine', f0: 1319, dur: 0.3, gain: 0.14 * v, attack: 0.01 });
      tone(b, d, t + 0.18, { type: 'sine', f0: 1568, dur: 0.5, gain: 0.14 * v, attack: 0.01 });
      return 0.8;
  }
  return 0.3;
}

// one note of the music: soft and long, a dark saw by war and a round triangle otherwise
export function playPad(b: Bus, dest: AudioNode, t: number, freq: number, dur: number, mood: Mood): void {
  const osc = b.ctx.createOscillator();
  const filt = b.ctx.createBiquadFilter();
  const g = b.ctx.createGain();
  osc.type = mood === 'war' ? 'sawtooth' : 'triangle';
  osc.frequency.value = freq;
  filt.type = 'lowpass';
  filt.frequency.value = mood === 'war' ? 520 : 1100;
  const peak = mood === 'war' ? 0.1 : 0.14;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(peak, t + dur * 0.35);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(filt);
  filt.connect(g);
  g.connect(dest);
  osc.start(t);
  osc.stop(t + dur + 0.05);
}

// a soft war drum under the music
export function playDrum(b: Bus, dest: AudioNode, t: number): void {
  tone(b, dest, t, { f0: 110, f1: 42, dur: 0.3, gain: 0.3 });
}

// a bird: two quick glides
export function playBird(b: Bus, dest: AudioNode, t: number, pan: number): void {
  const d = panned(b, dest, pan);
  tone(b, d, t, { f0: 2600, f1: 3800, dur: 0.08, gain: 0.05, attack: 0.01 });
  tone(b, d, t + 0.11, { f0: 3500, f1: 2500, dur: 0.07, gain: 0.045, attack: 0.01 });
  if (Math.random() < 0.5) tone(b, d, t + 0.22, { f0: 2900, f1: 3700, dur: 0.08, gain: 0.04, attack: 0.01 });
}

// a cricket: a short train of high pulses
export function playCricket(b: Bus, dest: AudioNode, t: number, pan: number): void {
  const d = panned(b, dest, pan);
  for (let k = 0; k < 6; k++) tone(b, d, t + k * 0.06, { f0: 4300, dur: 0.035, gain: 0.025, attack: 0.004 });
}
