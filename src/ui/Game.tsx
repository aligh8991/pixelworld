import { useCallback, useEffect, useRef, useState } from 'react';
import { T, KIND, KIND_NAMES, TERRAIN_NAMES, TILE, KINGDOM_COLORS } from '../shared/constants';
import type { TerrainStyle } from '../shared/constants';
import type { Brush, FromWorker, GameEvent, InspectInfo, SaveData, Stats } from '../shared/protocol';
import { GameRenderer } from '../render/GameRenderer';
import { SimClient } from './SimClient';
import { putSave } from '../save/storage';
import { resolutionCap, saveSettings } from '../save/settings';
import type { Settings } from '../save/settings';
import { terrainIcon, treeIcon, unitIcon, smiteIcon, wreckIcon, handIcon } from './icons';
import { KingdomList, HistoryLog, SettingsPanel } from './Panels';

export type StartConfig = { mode: 'new'; seed: number; size: number; style: TerrainStyle } | { mode: 'load'; data: SaveData };

interface Tool {
  id: string;
  label: string;
  icon: string;
  brush: Brush | null;
}

type Cat = 'god' | 'terrain' | 'life';

function buildTools(): Record<Cat, Tool[]> {
  const terrain: Tool[] = [T.DEEP, T.OCEAN, T.SAND, T.GRASS, T.FOREST, T.HILLS, T.MOUNTAIN, T.SNOW, T.SWAMP, T.LAVA, T.DESERT, T.SAVANNA, T.JUNGLE, T.TAIGA, T.TUNDRA, T.AUTUMN].map((t) => ({
    id: 't' + t,
    label: TERRAIN_NAMES[t],
    icon: terrainIcon(t),
    brush: { kind: 'terrain', terrain: t } as Brush,
  }));
  terrain.push({ id: 'tree', label: 'Tree', icon: treeIcon(), brush: { kind: 'tree' } });
  const life: Tool[] = [0, 1, 2, 3, 4, 5, 6].map((k) => ({ id: 'k' + k, label: KIND_NAMES[k], icon: unitIcon(k), brush: { kind: 'spawn', unit: k } as Brush }));
  life.push({ id: 'erase', label: 'Smite', icon: smiteIcon(), brush: { kind: 'erase' } });
  life.push({ id: 'wreck', label: 'Wreck', icon: wreckIcon(), brush: { kind: 'wreck' } });
  return { god: [{ id: 'inspect', label: 'Inspect', icon: handIcon(), brush: null }], terrain, life };
}

const SPEEDS = [0, 1, 2, 5, 10];
const SPEED_LABEL = ['II', '1x', '2x', '5x', '10x'];
const BRUSH_SIZES = [1, 2, 4];
const TOAST_KINDS = ['found', 'fall', 'starve', 'stage', 'predator', 'war', 'peace'];

interface Toast {
  id: number;
  text: string;
  x: number;
  y: number;
}

export function Game({ start, settings, onExit }: { start: StartConfig; settings: Settings; onExit: () => void }) {
  const host = useRef<HTMLDivElement>(null);
  const labelBox = useRef<HTMLDivElement>(null);
  const rend = useRef<GameRenderer | null>(null);
  const sim = useRef<SimClient | null>(null);
  const statsRef = useRef<Stats | null>(null);
  const quitAfterSave = useRef(false);
  const exitRef = useRef(onExit);
  exitRef.current = onExit;
  const [tools] = useState(buildTools);
  const [cat, setCat] = useState<Cat>('god');
  const [toolId, setToolId] = useState('inspect');
  const [size, setSize] = useState(1);
  const [speed, setSpeed] = useState(1);
  const [stats, setStats] = useState<Stats | null>(null);
  const [year, setYear] = useState(0);
  const [log, setLog] = useState<GameEvent[]>([]);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [info, setInfo] = useState<InspectInfo | null>(null);
  const [menu, setMenu] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [ready, setReady] = useState(false);
  const [localSettings, setLocalSettings] = useState(settings);

  const toolRef = useRef<Tool>(tools.god[0]);
  const sizeRef = useRef(1);
  const toastId = useRef(1);
  const pendingSlot = useRef<string>('auto');

  const post = useCallback((m: Parameters<SimClient['post']>[0]) => sim.current?.post(m), []);

  useEffect(() => {
    toolRef.current = Object.values(tools).flat().find((t) => t.id === toolId) as Tool;
    sizeRef.current = BRUSH_SIZES[size];
    const r = rend.current;
    if (r) {
      r.mode = toolRef.current.brush ? 'brush' : 'pan';
      r.setBrush(sizeRef.current);
    }
  }, [toolId, size, tools, ready]);

  useEffect(() => {
    let dead = false;
    const r = new GameRenderer({
      onTap: (x, y) => {
        post({ type: 'inspect', x, y, req: 1 });
      },
      onStroke: (x, y) => {
        const b = toolRef.current.brush;
        if (b) post({ type: 'apply', brush: b, x, y, radius: sizeRef.current });
      },
      onStrokeEnd: () => {},
    });
    const handle = (m: FromWorker) => {
      if (m.type === 'ready') {
        r.setTiles(m.tiles, m.kmeta);
        post({ type: 'speed', value: 1 });
        setReady(true);
      } else if (m.type === 'frame') {
        r.applyPatches(m.patches, m.kmeta);
        r.applyFrame(m.units);
        setYear(m.year);
        if (m.stats) {
          statsRef.current = m.stats;
          setStats(m.stats);
        }
        if (m.events.length > 0) {
          setLog((l) => l.concat(m.events).slice(-400));
          const fresh = m.events.filter((e) => TOAST_KINDS.indexOf(e.kind) >= 0).slice(0, 3);
          if (fresh.length > 0) {
            const add = fresh.map((e) => ({ id: toastId.current++, text: e.text, x: e.x, y: e.y }));
            setToasts((t) => t.concat(add).slice(-3));
            for (const a of add) setTimeout(() => setToasts((t) => t.filter((q) => q.id !== a.id)), 7000);
          }
        }
      } else if (m.type === 'inspect') {
        setInfo(m.info);
      } else if (m.type === 'saved') {
        // leave the game only after the save is really stored; if the browser refuses it, stay and say so
        putSave(m.slot, m.meta, m.data).then(
          () => {
            setNote('Saved to ' + (m.slot === 'auto' ? 'autosave' : 'slot ' + m.slot));
            if (quitAfterSave.current) exitRef.current();
          },
          () => {
            quitAfterSave.current = false;
            setNote('Could not save: the browser refused to store it. The game is still open.');
          },
        );
      }
    };
    const client = new SimClient(handle);
    sim.current = client;
    rend.current = r;
    r.init(host.current as HTMLElement, resolutionCap(settings.quality)).then(() => {
      if (dead) return;
      if (start.mode === 'new') client.post({ type: 'init', seed: start.seed, size: start.size, style: start.style });
      else client.post({ type: 'load', data: start.data });
    });
    return () => {
      dead = true;
      client.destroy();
      r.destroy();
      sim.current = null;
      rend.current = null;
    };
  }, []);

  // kingdom name labels: shown on the far map, fading out as you zoom in
  useEffect(() => {
    if (!ready) return;
    let raf = 0;
    const els = new Map<number, HTMLDivElement>();
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const r = rend.current;
      const box = labelBox.current;
      const st = statsRef.current;
      if (!r || !box || !st) return;
      const a = r.tileAt(0, 0);
      const b = r.tileAt(100, 100);
      const perTile = 100 / (b[0] - a[0]);
      const zoom = perTile / TILE;
      const alpha = Math.max(0, Math.min(1, (0.95 - zoom) / 0.35));
      const seen = new Set<number>();
      if (alpha > 0) {
        for (const k of st.list) {
          if (!k.alive) continue;
          seen.add(k.id);
          let el = els.get(k.id);
          if (!el) {
            el = document.createElement('div');
            el.style.cssText = 'position:absolute;left:0;top:0;padding:1px 5px;border:2px solid #fff;border-radius:3px;background:rgba(42,31,45,.78);color:#fff;font:bold 11px sans-serif;white-space:nowrap;pointer-events:none';
            box.appendChild(el);
            els.set(k.id, el);
          }
          el.textContent = k.name + ' ' + k.pop;
          el.style.borderColor = KINGDOM_COLORS[k.color % KINGDOM_COLORS.length];
          el.style.opacity = String(alpha);
          el.style.transform = 'translate(' + (k.x + 0.5 - a[0]) * perTile + 'px,' + (k.y + 0.5 - a[1]) * perTile + 'px) translate(-50%,-50%)';
        }
      }
      els.forEach((el, id) => {
        if (!seen.has(id)) {
          el.remove();
          els.delete(id);
        }
      });
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      els.forEach((el) => el.remove());
    };
  }, [ready]);

  useEffect(() => {
    if (!ready || settings.autosave <= 0) return;
    const id = setInterval(() => post({ type: 'save', slot: 'auto' }), settings.autosave * 60000);
    const vis = () => {
      if (document.visibilityState === 'hidden') post({ type: 'save', slot: 'auto' });
    };
    document.addEventListener('visibilitychange', vis);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', vis);
    };
  }, [ready, settings.autosave, post]);

  const jump = (x: number, y: number) => {
    rend.current?.centerOn(x, y, 3);
    setMenu(null);
  };
  const changeSpeed = (i: number) => {
    setSpeed(i);
    post({ type: 'speed', value: SPEEDS[i] });
  };
  const pick = (c: Cat, id: string) => {
    setCat(c);
    setToolId(id);
    if (c === 'god') setInfo(null);
  };
  const saveAndQuit = () => {
    if (!ready) {
      onExit();
      return;
    }
    quitAfterSave.current = true;
    setNote('Saving...');
    post({ type: 'save', slot: 'auto' });
  };
  const list = tools[cat];

  return (
    <div className="game">
      <div ref={host} className="map-host" />
      <div ref={labelBox} style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, overflow: 'hidden', pointerEvents: 'none', zIndex: 1 }} />
      <div className="topbar px-panel">
        <button className="px-btn sq" onClick={() => setMenu(menu ? null : 'main')}>=</button>
        <span className="year">Year {year}</span>
        <div className="speeds">
          {SPEED_LABEL.map((l, i) => (
            <button key={l} className={'px-btn sq' + (speed === i ? ' on' : '')} onClick={() => changeSpeed(i)}>{l}</button>
          ))}
        </div>
        <span className="stats">{stats ? stats.persons + ' people / ' + stats.kingdoms + ' kingdoms' : '...'}</span>
      </div>

      <div className="toasts">
        {toasts.map((t) => (
          <button key={t.id} className="toast px-panel" onClick={() => jump(t.x, t.y)}>{t.text}</button>
        ))}
      </div>

      {info && (
        <div className="inspect px-panel">
          <button className="px-btn sq close" onClick={() => setInfo(null)}>x</button>
          <b>{info.title}</b>
          {info.lines.map((l, i) => (
            <div key={i}>{l}</div>
          ))}
        </div>
      )}

      {menu && (
        <div className="modal">
          <div className="px-panel modal-box">
            <div className="tabs">
              {['main', 'kingdoms', 'history', 'save', 'settings'].map((m) => (
                <button key={m} className={'px-btn' + (menu === m ? ' on' : '')} onClick={() => setMenu(m)}>{m === 'main' ? 'menu' : m}</button>
              ))}
              <button className="px-btn sq" onClick={() => setMenu(null)}>x</button>
            </div>
            {menu === 'main' && (
              <div className="panel-body">
                <button className="px-btn big" onClick={() => setMenu(null)}>Resume</button>
                <button className="px-btn big" onClick={saveAndQuit}>Save and quit to title</button>
                <button className="px-btn big" onClick={onExit}>Quit without saving</button>
                <p className="hint">{note}</p>
              </div>
            )}
            {menu === 'kingdoms' && <KingdomList list={stats ? stats.list : []} onJump={jump} />}
            {menu === 'history' && <HistoryLog events={log} onJump={jump} />}
            {menu === 'save' && (
              <div className="panel-body">
                {['1', '2', '3'].map((s) => (
                  <button key={s} className="px-btn big" onClick={() => { pendingSlot.current = s; post({ type: 'save', slot: s }); }}>Save to slot {s}</button>
                ))}
                <p className="hint">{note}</p>
              </div>
            )}
            {menu === 'settings' && <SettingsPanel settings={localSettings} onChange={(s) => { setLocalSettings(s); saveSettings(s); }} />}
          </div>
        </div>
      )}

      <div className="toolbar px-panel">
        <div className="cats">
          {(['god', 'terrain', 'life'] as Cat[]).map((c) => (
            <button key={c} className={'px-btn' + (cat === c ? ' on' : '')} onClick={() => pick(c, tools[c][0].id)}>{c === 'god' ? 'God' : c === 'terrain' ? 'Terrain' : 'Life'}</button>
          ))}
          {['Weather', 'Disasters', 'Influence'].map((n) => (
            <button key={n} className="px-btn locked" disabled>{n}</button>
          ))}
        </div>
        <div className="tools">
          {cat !== 'god' && (
            <button className="px-btn sq" onClick={() => setSize((size + 1) % BRUSH_SIZES.length)}>{['S', 'M', 'L'][size]}</button>
          )}
          {list.map((t) => (
            <button key={t.id} className={'px-btn tool' + (toolId === t.id ? ' on' : '')} onClick={() => pick(cat, t.id)}>
              <img src={t.icon} alt="" />
              <span>{t.label}</span>
            </button>
          ))}
        </div>
      </div>
      {!ready && <div className="loading">Shaping the world...</div>}
    </div>
  );
}
