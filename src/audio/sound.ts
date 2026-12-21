import type { GameEvent } from '../shared/protocol';
import { Limiter, dayness, moodOf, nextNote, freqOf, planBolts, planEffects, planEvents, planFx, rainOver } from './plan';
import type { Cue, View } from './plan';
import { makeNoise, playBird, playCricket, playDrum, playPad, playSound } from './synth';
import type { Bus } from './synth';

// The sound of the game: the sound effects, the sounds of the world (wind, rain, birds by day, crickets by night) and the music, all made in the browser (see synth.ts).
// A phone lets a page make sound only after the player has touched it, so the engine wakes up on the first touch. Sound stops when the page is hidden.
// What is heard is planned in plan.ts; this file only plays it. With sound and music both off, the engine sleeps and uses no power.
// The music has two parts. By day, when there is no war, the guitar piece plays (public/music/lantern_road.ogg, made by tools/make_music.py); it is a file, so it is used only when it has loaded.
// By night and in war, and by day too when the file is not there, the tunes made in the browser play. The Music switch of the settings turns both off.
interface Config {
  sound: boolean;
  music: boolean;
  volume: number;
  wind: number;
}

// the most sounds that may ring at once
const MAX_VOICES = 20;
// the most cues taken from one frame
const MAX_CUES = 8;
// the volume of the music against the sound effects
const MUSIC_LEVEL = 0.45;
// the file of the guitar piece, from the folder of the page, and how loud it plays
const GUITAR_FILE = 'music/lantern_road.ogg';
const GUITAR_LEVEL = 0.8;
// how long the guitar keeps playing, silent, after it is not wanted, before it is paused; a short break in the day then does not restart the piece
const GUITAR_PAUSE_MS = 8000;

class SoundEngine {
  private ctx: AudioContext | null = null;
  private bus: Bus | null = null;
  private master: GainNode | null = null;
  private sfx: GainNode | null = null;
  private amb: GainNode | null = null;
  private mus: GainNode | null = null;
  private track: GainNode | null = null;
  private guitar: HTMLAudioElement | null = null;
  private guitarOk = false;
  private guitarSince = 0;
  private windGain: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private cfg: Config = { sound: true, music: true, volume: 0.7, wind: 1 };
  private unlocked = false;
  private running = false;
  private limiter = new Limiter();
  private effectsSeen = new Map<string, number>();
  private boltsSeen = new Set<string>();
  private voices = 0;
  private day = 0.5;
  private war = false;
  private rain = 0;
  private step = 5;
  private timers: number[] = [];
  private ticker = 0;

  constructor() {
    if (typeof document === 'undefined') return;
    const wake = (): void => this.unlock();
    for (const name of ['pointerdown', 'touchend', 'keydown']) document.addEventListener(name, wake, { passive: true });
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      if (document.visibilityState === 'hidden') {
        if (this.guitar) this.guitar.pause();
        void this.ctx.suspend();
      } else this.wakeUp();
    });
  }

  // the settings of the player: sound effects and the sounds of the world, music, the volume, and how strong the wind is
  configure(s: { sound: boolean; music?: boolean; volume?: number; windStrength: number }): void {
    this.cfg = { sound: s.sound, music: s.music !== false, volume: s.volume === undefined ? 0.7 : s.volume, wind: s.windStrength };
    this.levels();
    this.wakeUp();
  }

  // the game screen is open: the sounds of the world and the music play
  start(): void {
    this.running = true;
    this.effectsSeen.clear();
    this.boltsSeen.clear();
    if (this.unlocked) this.begin();
  }

  // the game screen is closed
  stop(): void {
    this.running = false;
    this.end();
  }

  // the time of day of the sky (0 to 1), whether there is a war, used for the birds, the crickets and the tune
  setScene(day: number, war: boolean): void {
    this.day = day;
    this.war = war;
  }

  // a frame of the simulation: what happened on the map, and the part of the map on the screen
  frame(input: { fx: ArrayLike<number>; effects: ArrayLike<number>; bolts: ArrayLike<number>; clouds: ArrayLike<number>; events: GameEvent[]; view: View }): void {
    this.rain = rainOver(input.clouds, input.view);
    if (!this.ready() || !this.cfg.sound) return;
    const cues: Cue[] = planFx(input.fx, input.view).concat(planEffects(input.effects, this.effectsSeen, input.view), planBolts(input.bolts, this.boltsSeen, input.view), planEvents(input.events));
    for (let i = 0; i < cues.length && i < MAX_CUES; i++) this.play(cues[i]);
  }

  // a button was pressed
  click(): void {
    if (this.ready() && this.cfg.sound) this.play({ sound: 'click', gain: 0.6, pan: 0, delay: 0 });
  }

  private ready(): boolean {
    return !!this.ctx && !!this.bus && this.ctx.state === 'running';
  }

  private play(c: Cue): void {
    if (!this.ctx || !this.bus || !this.sfx || this.voices >= MAX_VOICES || !this.limiter.allow(c.sound, performance.now())) return;
    const dur = playSound(this.bus, this.sfx, c.sound, this.ctx.currentTime + c.delay, c.gain, c.pan);
    this.voices++;
    window.setTimeout(() => {
      this.voices--;
    }, (dur + c.delay) * 1000);
  }

  // the first touch makes the sound engine; a phone does not allow it earlier
  private unlock(): void {
    if (this.unlocked) {
      this.wakeUp();
      return;
    }
    const Ctor = (window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext }).AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    const ctx = new Ctor();
    this.ctx = ctx;
    this.bus = { ctx, noise: makeNoise(ctx) };
    const master = ctx.createGain();
    master.connect(ctx.destination);
    const sfx = ctx.createGain();
    sfx.connect(master);
    const amb = ctx.createGain();
    amb.connect(master);
    // the music goes through a soft echo, which makes single notes sound like a tune in a room
    const mus = ctx.createGain();
    mus.connect(master);
    const delay = ctx.createDelay(1);
    delay.delayTime.value = 0.38;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.35;
    const wet = ctx.createGain();
    wet.gain.value = 0.4;
    mus.connect(delay);
    delay.connect(feedback);
    feedback.connect(delay);
    delay.connect(wet);
    wet.connect(master);
    // the guitar piece has its room in the file, so it goes straight to the master, silent until it is wanted
    const track = ctx.createGain();
    track.gain.value = 0;
    track.connect(master);
    this.master = master;
    this.sfx = sfx;
    this.amb = amb;
    this.mus = mus;
    this.track = track;
    this.loadGuitar(ctx, track);
    // the wind and the rain are noise that never stops, and only their volume changes
    this.windGain = this.loop(ctx, amb, 'bandpass', 450, 0.4);
    this.rainGain = this.loop(ctx, amb, 'highpass', 1800, 0.5);
    this.unlocked = true;
    this.levels();
    this.wakeUp();
    if (this.running) this.begin();
  }

  // starts to load the guitar piece; when the file is not there or cannot be played, the made tunes stay
  private loadGuitar(ctx: AudioContext, dest: AudioNode): void {
    if (typeof Audio === 'undefined') return;
    const el = new Audio();
    el.loop = true;
    el.preload = 'auto';
    el.addEventListener('canplaythrough', () => {
      this.guitarOk = true;
    });
    el.addEventListener('error', () => {
      this.guitarOk = false;
    });
    el.src = new URL(GUITAR_FILE, document.baseURI).href;
    try {
      ctx.createMediaElementSource(el).connect(dest);
    } catch (e) {
      return;
    }
    this.guitar = el;
  }

  private loop(ctx: AudioContext, dest: AudioNode, type: BiquadFilterType, freq: number, q: number): GainNode {
    const src = ctx.createBufferSource();
    src.buffer = (this.bus as Bus).noise;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.value = 0;
    src.connect(f);
    f.connect(g);
    g.connect(dest);
    src.start();
    return g;
  }

  private levels(): void {
    if (!this.ctx || !this.master || !this.sfx || !this.amb || !this.mus) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(Math.max(0, Math.min(1, this.cfg.volume)), t, 0.05);
    this.sfx.gain.setTargetAtTime(this.cfg.sound ? 1 : 0, t, 0.05);
    this.amb.gain.setTargetAtTime(this.cfg.sound ? 1 : 0, t, 0.3);
    this.mus.gain.setTargetAtTime(this.cfg.music ? MUSIC_LEVEL : 0, t, 0.5);
  }

  // with nothing to play the engine sleeps; with something it runs
  private wakeUp(): void {
    if (!this.ctx || document.visibilityState === 'hidden') return;
    if (this.cfg.sound || this.cfg.music) void this.ctx.resume();
    else void this.ctx.suspend();
  }

  private begin(): void {
    this.end();
    this.ticker = window.setInterval(() => this.tick(), 500);
    this.later(() => this.birdsAndCrickets(), 2000);
    this.later(() => this.music(), 1500);
  }

  private end(): void {
    window.clearInterval(this.ticker);
    for (const t of this.timers) window.clearTimeout(t);
    this.timers = [];
    if (this.ctx && this.windGain && this.rainGain) {
      this.windGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.2);
      this.rainGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.2);
    }
    if (this.ctx && this.track) this.track.gain.setTargetAtTime(0, this.ctx.currentTime, 0.2);
    if (this.guitar) this.guitar.pause();
  }

  private later(fn: () => void, ms: number): void {
    this.timers.push(window.setTimeout(fn, ms));
  }

  // whether the guitar piece is the music right now: on, in the day, in peace, and loaded
  private guitarTurn(): boolean {
    return this.guitarOk && this.cfg.music && moodOf(this.day, this.war) === 'calm';
  }

  // twice a second: the wind and the rain follow the weather and the settings, and the guitar comes and goes
  private tick(): void {
    if (!this.ctx || !this.windGain || !this.rainGain || !this.ready()) return;
    const t = this.ctx.currentTime;
    this.windGain.gain.setTargetAtTime(this.cfg.sound ? 0.02 + 0.045 * this.cfg.wind : 0, t, 0.6);
    this.rainGain.gain.setTargetAtTime(this.cfg.sound ? this.rain * 0.14 : 0, t, 0.6);
    const el = this.guitar;
    if (!el || !this.track) return;
    const want = this.guitarTurn();
    this.track.gain.setTargetAtTime(want ? GUITAR_LEVEL : 0, t, 1.5);
    const now = performance.now();
    if (want) {
      this.guitarSince = now;
      if (el.paused) el.play().catch(() => undefined);
    } else if (!el.paused && now - this.guitarSince > GUITAR_PAUSE_MS) {
      el.pause();
    }
  }

  // a bird now and then by day (not in the rain), and crickets by night
  private birdsAndCrickets(): void {
    if (this.running && this.ready() && this.cfg.sound && this.ctx && this.bus && this.amb) {
      const light = dayness(this.day);
      const pan = Math.random() * 1.6 - 0.8;
      if (light > 0.55 && this.rain < 0.2) playBird(this.bus, this.amb, this.ctx.currentTime, pan);
      else if (light < 0.3) playCricket(this.bus, this.amb, this.ctx.currentTime, pan);
    }
    if (this.running) this.later(() => this.birdsAndCrickets(), 2500 + Math.random() * 5000);
  }

  // the next note of the made tune (silent while the guitar piece is the music), and then the one after it
  private music(): void {
    let wait = 3000;
    if (this.running && this.ready() && this.cfg.music && this.ctx && this.bus && this.mus && !this.guitarTurn()) {
      const mood = moodOf(this.day, this.war);
      const next = nextNote(mood, Math.random, this.step);
      this.step = next.step;
      const t = this.ctx.currentTime;
      playPad(this.bus, this.mus, t, freqOf(next.note.note), next.note.dur, mood);
      if (next.note.fifth) playPad(this.bus, this.mus, t, freqOf(next.note.note + 7), next.note.dur, mood);
      if (mood === 'war') playDrum(this.bus, this.mus, t);
      wait = next.note.wait * 1000;
    }
    if (this.running) this.later(() => this.music(), wait);
  }
}

export const sound = new SoundEngine();
