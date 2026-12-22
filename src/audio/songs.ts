import { dayness } from './plan';

// The five songs of the game (the files are in public/music, made by tools/songs; see docs/music.md) and which of them suits the moment.
export type Track = 'lantern_road' | 'harvest_fair' | 'moonlit_cloister' | 'iron_banners' | 'hearth_and_rain';

// the file of each song, from the folder of the page
export const TRACK_FILES: Record<Track, string> = {
  lantern_road: 'music/lantern_road.ogg',
  harvest_fair: 'music/harvest_fair.ogg',
  moonlit_cloister: 'music/moonlit_cloister.ogg',
  iron_banners: 'music/iron_banners.ogg',
  hearth_and_rain: 'music/hearth_and_rain.ogg',
};

// how much rain over the screen starts the rain song, and the smaller amount that keeps it, so a passing shower does not make the songs flicker
const RAIN_START = 0.5;
const RAIN_KEEP = 0.15;

// The songs that suit the moment: war first, then rain, then night, and else the two songs of the day. current is the song that is playing (or null).
export function tracksFor(day: number, war: boolean, rain: number, current: Track | null): Track[] {
  if (war) return ['iron_banners'];
  if (rain >= (current === 'hearth_and_rain' ? RAIN_KEEP : RAIN_START)) return ['hearth_and_rain'];
  if (dayness(day) < 0.3) return ['moonlit_cloister'];
  return ['lantern_road', 'harvest_fair'];
}

// The next song: one of the options, and not the song that was just played when there is another to choose. The options are never empty.
export function nextTrack(options: Track[], last: Track | null, rng: () => number): Track {
  const others = options.filter((t) => t !== last);
  const pool = others.length > 0 ? others : options;
  return pool[Math.min(pool.length - 1, Math.floor(rng() * pool.length))];
}
