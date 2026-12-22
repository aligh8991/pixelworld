import type { GameEvent } from '../shared/protocol';
import { Limiter, dayness, moodOf, nextNote, freqOf, planBolts, planEffects, planEvents, planFx, rainOver } from './plan';
import type { Cue, View } from './plan';
import { TRACK_FILES, nextTrack, tracksFor } from './songs';
import type { Track } from './songs';
import { makeNoise, playBird, playCricket, playDrum, playPad, playSound } from './synth';
import type { Bus } from './synth';

// The sound of the game: the sound effects, the sounds of the world (wind, rain, birds by day, crickets by night) and the music, all made in the browser (see synth.ts) except the songs.
// A phone lets a page make sound only after the player has touched it, so the engine wakes up on the first touch. Sound stops when the page is hidden.
// What is heard is planned in plan.ts and songs.ts; this file only plays it. With sound and music both off, the engine sleeps and uses no power.
// The music has two parts. The five songs are files (public/music, see docs/music.md): the song that suits the moment plays (songs.ts: war, rain, night, or one of the two songs of the day),
// and the next one fades in as it ends or as the moment changes. A song is used only when its file has loaded; when no file can be played, the tunes made in the browser play instead.
// The Music switch of the settings turns both off. Three levels can be set: the master volume, the music volume and the volume of the effects and the world.
interface Config {
  sound: boolean;
  music: boolean;
  volume: number;
  musicVolume: number;
  soundVolume: number;
  wind: number;
}

interface Deck {
  el: HTMLAudioElement;
  gain: GainNode;
  track: Track | null;
}

// the most sounds that may ring at once
const MAX_VOICES = 20;
// the most cues taken from one frame
const MAX_CUES = 8;
// the volume of the made tunes against the sound effects
const MUSIC_LEVEL = 0.45;
// how loud the songs play (the files are mixed to be even, so one level suits them all)
const SONG_LEVEL = 0.8;
// how loud the endless noise of the wind and the rain is (1 was too loud on the phone; 0.65 is about 3.7 dB quieter)
const NOISE_LEVEL = 0.65;
// how long a song takes to fade out and the next to fade in, in seconds
const FADE_S = 3;
// how long the moment must stay wrong for the song before another song takes over, so a short change (a shower, a quick war) does not cut a song
const SWITCH_MS = 4000;
// how long the songs keep playing, silent, after they are not wanted, before they are paused; a short break then does not restart the song
const PAUSE_MS = 8000;
// a song that has just begun does not start its fade-out for this long
const MIN_PLAY_MS = 10000;

class SoundEngine {
  private ctx: AudioContext | null = null;
  private bus: Bus | null = null;
  private master: GainNode | null = null;
  private sfx: GainNode | null = null;
  private amb: GainNode | null = null;
  private mus: GainNode | null = null;
  private track: GainNode | null = null;
  private decks: Deck[] = [];
  private active = -1;
  private failed = new Set<Track>();
  private unsuitable = 0;
  private changedAt = 0;
  private quietSince = 0;
  private windGain: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private cfg: Config = { sound: true, music: true, volume: 0.7, musicVolume: 0.8, soundVolume: 1, wind: 1 };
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
        for (const d of this.decks) d.el.pause();
        void this.ctx.suspend();
      } else this.wakeUp();
    });
  }

  // the settings of the player: sound effects and the sounds of the world, music, the three volumes, and how strong the wind is
  configure(s: { sound: boolean; music?: boolean; volume?: number; musicVolume?: number; soundVolume?: number; windStrength: number }): void {
    this.cfg = {
      sound: s.sound,
      music: s.music !== false,
      volume: s.volume === undefined ? 0.7 : s.volume,
      musicVolume: s.musicVolume === undefined ? 0.8 : s.musicVolume,
      soundVolume: s.soundVolume === undefined ? 1 : s.soundVolume,
      wind: s.windStrength,
    };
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

  // the time of day of the sky (0 to 1), whether there is a war, used for the birds, the crickets and the music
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
    // the made tunes go through a soft echo, which makes single notes sound like a tune in a room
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
    // the songs have their room in the files, so they go straight to the master, silent until they are wanted
    const track = ctx.createGain();
    track.gain.value = 0;
    track.connect(master);
    this.master = master;
    this.sfx = sfx;
    this.amb = amb;
    this.mus = mus;
    this.track = track;
    this.loadDecks(ctx, track);
    // the wind and the rain are noise that never stops, and only their volume changes
    this.windGain = this.loop(ctx, amb, 'bandpass', 450, 0.4);
    this.rainGain = this.loop(ctx, amb, 'highpass', 1800, 0.5);
    this.unlocked = true;
    this.levels();
    this.wakeUp();
    if (this.running) this.begin();
  }

  // makes the two players of the songs (one plays while the other fades in); when they cannot be made, the made tunes stay
  private loadDecks(ctx: AudioContext, dest: AudioNode): void {
    if (typeof Audio === 'undefined') return;
    const made: Deck[] = [];
    for (let i = 0; i < 2; i++) {
      const el = new Audio();
      el.preload = 'auto';
      const gain = ctx.createGain();
      gain.gain.value = 0;
      const deck: Deck = { el, gain, track: null };
      // a file that cannot be loaded or played is left out from then on
      el.addEventListener('error', () => {
        if (deck.track) this.failed.add(deck.track);
        if (this.decks[this.active] === deck) this.active = -1;
      });
      try {
        ctx.createMediaElementSource(el).connect(gain);
      } catch (e) {
        return;
      }
      gain.connect(dest);
      made.push(deck);
    }
    this.decks = made;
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
    this.master.gain.setTargetAtTime(unit(this.cfg.volume), t, 0.05);
    this.sfx.gain.setTargetAtTime(this.cfg.sound ? unit(this.cfg.soundVolume) : 0, t, 0.05);
    this.amb.gain.setTargetAtTime(this.cfg.sound ? unit(this.cfg.soundVolume) : 0, t, 0.3);
    this.mus.gain.setTargetAtTime(this.cfg.music ? MUSIC_LEVEL * unit(this.cfg.musicVolume) : 0, t, 0.5);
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
    for (const d of this.decks) d.el.pause();
    this.active = -1;
    this.unsuitable = 0;
    this.quietSince = 0;
  }

  private later(fn: () => void, ms: number): void {
    this.timers.push(window.setTimeout(fn, ms));
  }

  // twice a second: the wind and the rain follow the weather and the settings, and the songs come and go
  private tick(): void {
    if (!this.ctx || !this.windGain || !this.rainGain || !this.ready()) return;
    const t = this.ctx.currentTime;
    this.windGain.gain.setTargetAtTime(this.cfg.sound ? (0.02 + 0.045 * this.cfg.wind) * NOISE_LEVEL : 0, t, 0.6);
    this.rainGain.gain.setTargetAtTime(this.cfg.sound ? this.rain * 0.14 * NOISE_LEVEL : 0, t, 0.6);
    this.songs(t);
  }

  // the songs: starts one when none plays, changes it when the moment no longer suits it (after a few seconds), and starts the next one just before it ends
  private songs(t: number): void {
    if (!this.track || this.decks.length === 0) return;
    const now = performance.now();
    const cur = this.active >= 0 ? this.decks[this.active] : null;
    const options = tracksFor(this.day, this.war, this.rain, cur ? cur.track : null).filter((x) => !this.failed.has(x));
    if (!this.cfg.music || options.length === 0) {
      this.track.gain.setTargetAtTime(0, t, 1);
      if (cur) {
        if (this.quietSince === 0) this.quietSince = now;
        else if (now - this.quietSince > PAUSE_MS) {
          for (const d of this.decks) d.el.pause();
          this.active = -1;
          this.quietSince = 0;
        }
      }
      return;
    }
    this.quietSince = 0;
    this.track.gain.setTargetAtTime(SONG_LEVEL * unit(this.cfg.musicVolume), t, 1.5);
    if (!cur) {
      this.startSong(options, null, t);
      return;
    }
    if (cur.track === null || options.indexOf(cur.track) < 0) {
      if (this.unsuitable === 0) this.unsuitable = now;
      else if (now - this.unsuitable > SWITCH_MS) this.startSong(options, cur, t);
      return;
    }
    this.unsuitable = 0;
    // one song for the moment loops; with two to choose from, the next one follows
    cur.el.loop = options.length === 1;
    const left = cur.el.duration - cur.el.currentTime;
    if (cur.el.ended || (!cur.el.loop && Number.isFinite(left) && left < FADE_S + 0.5 && now - this.changedAt > MIN_PLAY_MS)) this.startSong(options, cur, t);
    else if (cur.el.paused) cur.el.play().catch(() => undefined);
  }

  // starts the next song on the player that is free and fades the one that plays out
  private startSong(options: Track[], cur: Deck | null, t: number): void {
    const to = cur === this.decks[0] ? 1 : 0;
    const deck = this.decks[to];
    const next = nextTrack(options, cur ? cur.track : null, Math.random);
    deck.track = next;
    deck.el.src = new URL(TRACK_FILES[next], document.baseURI).href;
    deck.el.loop = options.length === 1;
    deck.gain.gain.cancelScheduledValues(t);
    deck.gain.gain.setValueAtTime(0, t);
    deck.gain.gain.setTargetAtTime(1, t, FADE_S / 3);
    deck.el.play().catch(() => undefined);
    if (cur) {
      const old = cur;
      old.gain.gain.cancelScheduledValues(t);
      old.gain.gain.setTargetAtTime(0, t, FADE_S / 3);
      window.setTimeout(() => {
        if (this.decks[this.active] !== old) old.el.pause();
      }, FADE_S * 1000 + 500);
    }
    this.active = to;
    this.unsuitable = 0;
    this.changedAt = performance.now();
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

  // the next note of the made tune (silent while a song is the music), and then the one after it
  private music(): void {
    let wait = 3000;
    if (this.running && this.ready() && this.cfg.music && this.ctx && this.bus && this.mus && this.active < 0) {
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

// a level kept between 0 and 1
function unit(v: number): number {
  return Math.max(0, Math.min(1, v));
}

export const sound = new SoundEngine();
