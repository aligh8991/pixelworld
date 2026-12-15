import type { CSSProperties, ReactNode } from 'react';

// The few building blocks every screen is made of, so they all look and size the same.

// a row of buttons that share one border, one of them chosen
export function Seg<T extends string | number>({ options, value, onChange, labels }: { options: T[]; value: T; onChange: (v: T) => void; labels?: string[] }) {
  return (
    <div className="seg" role="group">
      {options.map((o, i) => (
        <button key={String(o)} className={'px-btn' + (o === value ? ' on' : '')} onClick={() => onChange(o)}>
          {labels ? labels[i] : String(o)}
        </button>
      ))}
    </div>
  );
}

// a label with its value on one line, and a slider under it
export function Slider({ label, value, min, max, step, format, onChange, hint }: { label: string; value: number; min: number; max: number; step: number; format?: (v: number) => string; onChange: (v: number) => void; hint?: string }) {
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <div>
      <div className="slider-top">
        <span>{label}</span>
        <b className="val">{format ? format(value) : value}</b>
      </div>
      <input type="range" className="px-range" min={min} max={max} step={step} value={value} style={{ '--pct': pct + '%' } as CSSProperties} onChange={(e) => onChange(Number(e.target.value))} />
      {hint && <p className="hint">{hint}</p>}
    </div>
  );
}

// a titled box that groups related controls
export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="px-card">
      <h3 className="card-title">{title}</h3>
      {children}
    </section>
  );
}

// a full screen: a header with a back button and a title, a scrolling body, and buttons pinned at the bottom
export function Page({ title, onBack, children, footer }: { title: string; onBack?: () => void; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="page">
      <header className="page-head">
        {onBack ? (
          <button className="px-btn sq" aria-label="Back" onClick={onBack}>
            &lt;
          </button>
        ) : (
          <span className="head-spacer" />
        )}
        <h1 className="page-title">{title}</h1>
        <span className="head-spacer" />
      </header>
      <div className="page-body">{children}</div>
      {footer && <footer className="page-foot">{footer}</footer>}
    </div>
  );
}
