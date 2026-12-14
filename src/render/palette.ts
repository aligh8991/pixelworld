export const OUTLINE = '#2a1f2d';

export const TERRAIN_COLORS: string[][] = [
  ['#2c63a6', '#3570b4', '#255a99'],
  ['#3f93cf', '#4da1dc', '#3786c3'],
  ['#ecd49b', '#f6e3b0', '#d6ba7c'],
  ['#86bd54', '#9bd065', '#73a847'],
  ['#5f9a46', '#6dab50', '#508a3c'],
  ['#a99a5c', '#bcad6c', '#968748'],
  ['#85808a', '#9b96a0', '#6f6a76'],
  ['#eef2f7', '#ffffff', '#cfd8e6'],
  ['#667d4a', '#738d56', '#586b3f'],
  ['#e8541c', '#ffb52e', '#b83a14'],
];

export const FOAM = '#e4f6fa';

export const SKIN = ['#f1c7a0', '#f5dcc0', '#7fae4a', '#e0a67c'];
export const HAIR = ['#6b4423', '#f2e08a', '#2f3a22', '#9a9aa8'];
export const NEUTRAL_CLOTH = '#a58b6b';

export function shade(hex: string, f: number): string {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.min(255, Math.round(((n >> 16) & 255) * f)));
  const g = Math.max(0, Math.min(255, Math.round(((n >> 8) & 255) * f)));
  const b = Math.max(0, Math.min(255, Math.round((n & 255) * f)));
  return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
}
