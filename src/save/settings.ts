export interface Settings {
  quality: 'low' | 'medium' | 'high';
  autosave: number;
  sound: boolean;
}

const KEY = 'pixelworld.settings';
export const DEFAULT_SETTINGS: Settings = { quality: 'medium', autosave: 3, sound: true };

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
