// One wind blows over the whole world. It is a formula of place and time, so nothing has to be stored or simulated:
// any plant can ask how hard the wind blows where it stands. Positions are in art pixels, time in milliseconds.
// Gusts roll across the map as slow fronts, and a quick flutter on top keeps neighbouring plants out of step.
// The result is about -0.4 (a gentle lean back) to 1.5 (a hard gust); 0.12 is the steady breeze.
export function windAt(x: number, y: number, ms: number): number {
  const t = ms / 1000;
  const front = Math.sin(x * 0.0042 + y * 0.0026 - t * 0.5);
  const gust = front > 0 ? front * front : 0;
  const flutter = Math.sin(t * 2.3 + x * 0.071 + y * 0.053);
  return 0.12 + 0.88 * gust + flutter * (0.18 + 0.3 * gust);
}
