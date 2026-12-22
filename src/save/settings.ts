export type TimeMode = 'auto' | 'day' | 'night';

export interface Settings {
  quality: 'low' | 'medium' | 'high';
  autosave: number;
  // sound effects and the sounds of the world (wind, rain, birds, crickets)
  sound: boolean;
  // the music (a settings file from before the music has none, and it is on)
  music?: boolean;
  // how loud everything is, 0 to 1 (a settings file from before the volume has none, and it is 0.7)
  volume?: number;
  // how loud the music is against the rest, 0 to 1 (an older settings file has none, and it is 0.8)
  musicVolume?: number;
  // how loud the sound effects and the sounds of the world are, 0 to 1 (an older settings file has none, and it is 1)
  soundVolume?: number;
  // how far plants lean in the wind (0 = still, 1 = normal, 2 = strong) and how fast the gusts roll by (0 = frozen)
  windStrength: number;
  windSpeed: number;
  // how strong the reflections on the water and the sun and moon glitter are (0 = none, 1 = normal, 2 = strong)
  reflectStrength: number;
  // how many real minutes a day and night last (0 = it stays daytime)
  dayMinutes: number;
  // the day runs by itself (auto), or stays day or night
  timeMode: TimeMode;
  // show the frame rate on the game screen
  showFps: boolean;
  // the screen shakes in an earthquake or when a meteor hits; off keeps the screen still
  screenShake: boolean;
  // the interface moves a little (windows open in steps, bars slide, a number flashes when it changes); off keeps it still
  uiMotion: boolean;
}

const KEY = 'pixelworld.settings';
export const DEFAULT_SETTINGS: Settings = { quality: 'medium', autosave: 3, sound: true, music: true, volume: 0.7, musicVolume: 0.8, soundVolume: 1, windStrength: 1, windSpeed: 1, reflectStrength: 1, dayMinutes: 8, timeMode: 'auto', showFps: false, screenShake: true, uiMotion: true };

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch (e) {
    // ignore corrupt settings
  }
  return { ...DEFAULT_SETTINGS };
}

export function saveSettings(s: Settings): void {
  localStorage.setItem(KEY, JSON.stringify(s));
}

export function resolutionCap(q: Settings['quality']): number {
  return q === 'low' ? 1 : q === 'medium' ? 1.5 : 2;
}
