import { loadSettings } from '../save/settings';

// The wind and water settings as the renderer reads them every frame. They start from the saved settings and the
// settings panel changes them while the game runs, so a slider takes effect at once.
export const windTuning = { strength: 1, speed: 1, reflect: 1 };

function fix(v: unknown, fallback: number, max: number): number {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(0, Math.min(max, n)) : fallback;
}

export function setWindTuning(strength: number, speed: number, reflect: number): void {
  windTuning.strength = fix(strength, 1, 2);
  windTuning.speed = fix(speed, 1, 3);
  windTuning.reflect = fix(reflect, 1, 2);
}

const saved = loadSettings();
setWindTuning(saved.windStrength, saved.windSpeed, saved.reflectStrength);
