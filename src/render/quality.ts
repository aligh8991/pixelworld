// Quality presets: how much of the heavy decoration the map draws. High is everything the game can show; the lower
// presets draw fewer swaying plants, reflections, glints, glows and raindrops, and render at a lower resolution, so weaker phones keep a steady frame rate.
// The caps never remove what matters for play (buildings, people, ships); trees only have a high safety cap.
export type QualityName = 'low' | 'medium' | 'high';

export interface QualityProfile {
  // the most device pixels per css pixel the map is drawn with
  resolution: number;
  // the most sprites of each kind on screen
  trees: number;
  plants: number;
  flags: number;
  lights: number;
  puffs: number;
  reflections: number;
  shipReflections: number;
  glints: number;
  // the most raindrops, snowflakes and heat sparks on screen, shared between all weather clouds
  raindrops: number;
  // the share of flowers and grass tufts (plantDensity) and of water glints (glintDensity) that is drawn, 0 to 1
  plantDensity: number;
  glintDensity: number;
}

export const QUALITY: Record<QualityName, QualityProfile> = {
  low: { resolution: 1, trees: 2500, plants: 600, flags: 150, lights: 250, puffs: 80, reflections: 150, shipReflections: 40, glints: 250, raindrops: 100, plantDensity: 0.4, glintDensity: 0.5 },
  medium: { resolution: 1.5, trees: 4500, plants: 1600, flags: 300, lights: 600, puffs: 250, reflections: 450, shipReflections: 80, glints: 600, raindrops: 260, plantDensity: 0.75, glintDensity: 0.8 },
  high: { resolution: 2, trees: 6000, plants: 2500, flags: 400, lights: 900, puffs: 400, reflections: 700, shipReflections: 120, glints: 900, raindrops: 480, plantDensity: 1, glintDensity: 1 },
};

export function qualityOf(name: string): QualityProfile {
  return name === 'low' ? QUALITY.low : name === 'high' ? QUALITY.high : QUALITY.medium;
}
