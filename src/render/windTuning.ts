import { loadSettings } from '../save/settings';
import type { TimeMode } from '../save/settings';

// The wind, water, day and quality settings as the renderer reads them every frame. They start from the saved settings and the
// settings panel changes them while the game runs, so a slider takes effect at once.
// dayMinutes is how long a day lasts in real minutes; timeMode says whether the day runs by itself or stays day or night;
// quality is the preset name (see quality.ts).
export const windTuning = { strength: 1, speed: 1, reflect: 1, dayMinutes: 8, timeMode: 'auto' as TimeMode, quality: 'medium' };

// the settings the renderer cares about
export interface TuningSource {
  windStrength: number;
  windSpeed: number;
  reflectStrength: number;
  dayMinutes: number;
  timeMode: string;
  quality: string;
}

function fix(v: unknown, fallback: number, max: number): number {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(0, Math.min(max, n)) : fallback;
}

export function setWindTuning(s: TuningSource): void {
  windTuning.strength = fix(s.windStrength, 1, 2);
  windTuning.speed = fix(s.windSpeed, 1, 3);
  windTuning.reflect = fix(s.reflectStrength, 1, 2);
  windTuning.dayMinutes = fix(s.dayMinutes, 8, 30);
  windTuning.timeMode = s.timeMode === 'day' || s.timeMode === 'night' ? s.timeMode : 'auto';
  windTuning.quality = s.quality === 'low' || s.quality === 'high' ? s.quality : 'medium';
}

setWindTuning(loadSettings());
