import { useState } from 'react';
import type { CSSProperties } from 'react';

// The sharpness lab (docs/fonts.md): a pixel font is crisp only when each of its design pixels covers a whole number of screen pixels.
// A phone draws a CSS pixel as several screen pixels (the device pixel ratio, 2.75 on many 440 dpi phones), so the sizes that stay crisp are not the round ones.
// This screen sets both fonts at sizes counted in screen pixels, 4 apart, so the sharp ones can be told by eye. Open the game address with #sharp after it.

const PARCH = '#f3e6c4';
const INK = '#2a1d14';
const SIZES = [24, 28, 32, 36, 40, 44, 48, 52, 56, 60, 64];
const MODES = ['auto', 'optimizeSpeed', 'geometricPrecision'] as const;

const btn: CSSProperties = { minHeight: 48, padding: '0 16px', border: '2px solid #1f1620', color: PARCH, background: '#7a5434', fontWeight: 700, fontSize: 14, fontFamily: "'Courier New',monospace", cursor: 'pointer' };

function Block({ title, family, sample, dpr, mode }: { title: string; family: string; sample: string; dpr: number; mode: (typeof MODES)[number] }) {
  return (
    <div style={{ background: PARCH, color: INK, border: '4px solid #1f1620', padding: 16, display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ fontFamily: "'Courier New',monospace", fontWeight: 700, fontSize: 14 }}>{title}</div>
      {SIZES.map((d) => (
        <div key={d}>
          <div style={{ fontFamily: "'Courier New',monospace", fontSize: 11, opacity: 0.7 }}>{d} screen px = {(d / dpr).toFixed(2)} CSS px</div>
          <div style={{ fontFamily: family, fontSize: d / dpr, lineHeight: 1.2, whiteSpace: 'nowrap', overflow: 'hidden', textRendering: mode, fontKerning: 'none', fontSynthesis: 'none' }}>
            {sample} <span style={{ fontWeight: 700 }}>{sample}</span>
          </div>
        </div>
      ))}
    </div>
  );
}

export function SharpLab({ onBack }: { onBack: () => void }) {
  const [m, setM] = useState(0);
  const dpr = window.devicePixelRatio || 1;
  return (
    <div style={{ position: 'fixed', inset: 0, overflowY: 'auto', background: '#2a1d14', padding: 16, zIndex: 50, fontFamily: "'Courier New',monospace" }}>
      <div style={{ maxWidth: 720, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button onClick={onBack} style={btn}>Back</button>
          <div style={{ color: '#ffd23a', fontWeight: 700, fontSize: 18 }}>Sharpness lab</div>
        </div>
        <div style={{ color: PARCH, fontSize: 14 }}>This phone draws {dpr} screen pixels for each CSS pixel. Each line below is a size counted in screen pixels. Find the lines where the letters have clean square edges with no grey fuzz, and tell me their sizes for both fonts and both weights.</div>
        <button onClick={() => setM((m + 1) % MODES.length)} style={{ ...btn, alignSelf: 'flex-start', background: '#d9a62b', color: INK }}>Text rendering: {MODES[m]}</button>
        <Block title="Pixelify Sans, regular and bold" family="'Pixelify Sans',monospace" sample="Rarok 40/40 Age 23" dpr={dpr} mode={MODES[m]} />
        <Block title="Silkscreen, regular and bold" family="'Silkscreen',monospace" sample="HP 40 AGE 23 DMG" dpr={dpr} mode={MODES[m]} />
      </div>
    </div>
  );
}
