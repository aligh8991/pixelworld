import { useCallback, useEffect, useRef, useState } from 'react';
import { TILE, KINGDOM_COLORS } from '../shared/constants';
import type { TerrainStyle } from '../shared/constants';
import type { Brush, EditOp, FromWorker, GameEvent, GenOptions, InspectInfo, Laws, SaveData, Stats } from '../shared/protocol';
import { GameRenderer } from '../render/GameRenderer';
import { CombatFx } from '../render/combatFx';
import { setFireData } from '../render/weatherFx';
import { setWindTuning } from '../render/windTuning';
import { periodOf } from '../render/sky';
import { SimClient } from './SimClient';
import { putSave } from '../save/storage';
import { resolutionCap, saveSettings } from '../save/settings';
import type { Settings, TimeMode } from '../save/settings';
import { menuIcon, pauseIcon, playIcon, sunIcon, moonIcon, autoIcon } from './icons';
import { PixelIcon } from './pixelIcons';
import { InspectPanel } from './InspectPanel';
import { GameMenu } from './GameMenu';
import { buildTools, CATS, CAT_LABEL, BRUSH_SIZES, BRUSH_DOT, BRUSH_NAME } from './tools';
import type { Cat, Tool } from './tools';
import { loadLaws, saveLaws } from './lawList';

export type StartConfig = { mode: 'new'; seed: number; size: number; style: TerrainStyle; options?: GenOptions } | { mode: 'load'; data: SaveData };

// the game speeds you can step through; pause is its own button
const RUN_SPEEDS = [1, 2, 5, 10];
const TOAST_KINDS = ['found', 'fall', 'starve', 'stage', 'predator', 'war', 'peace', 'rebel', 'alliance', 'info', 'discovery'];
const TIME_NEXT: Record<TimeMode, TimeMode> = { auto: 'day', day: 'night', night: 'auto' };
const TIME_NAME: Record<TimeMode, string> = { auto: 'Auto', day: 'Always day', night: 'Always night' };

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
  const combat = useRef<CombatFx | null>(null);
  const sim = useRef<SimClient | null>(null);
  const statsRef = useRef<Stats | null>(null);
  const quitAfterSave = useRef(false);
  const exitRef = useRef(onExit);
  exitRef.current = onExit;
  const [tools] = useState(buildTools);
  const [cat, setCat] = useState<Cat>('god');
  const [toolId, setToolId] = useState('inspect');
  const [size, setSize] = useState(1);
  const [runIdx, setRunIdx] = useState(0);
  const [paused, setPaused] = useState(false);
  const [stats, setStats] = useState<Stats | null>(null);
  const [year, setYear] = useState(0);
  const [period, setPeriod] = useState('');
  const [fps, setFps] = useState(0);
  const [hudNote, setHudNote] = useState('');
  const [log, setLog] = useState<GameEvent[]>([]);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [info, setInfo] = useState<InspectInfo | null>(null);
  const [menu, setMenu] = useState<string | null>(null);
  const [confirmQuit, setConfirmQuit] = useState(false);
  const [note, setNote] = useState('');
  const [ready, setReady] = useState(false);
  const [localSettings, setLocalSettings] = useState(settings);
  const [laws, setLaws] = useState<Laws>(loadLaws);

  const toolRef = useRef<Tool>(tools.god[0]);
  const sizeRef = useRef(1);
  const lawsRef = useRef(laws);
  lawsRef.current = laws;
  const toastId = useRef(1);
  const hudTimer = useRef(0);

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
      onStroke: (x, y, first) => {
        const b = toolRef.current.brush;
        if (!b) return;
        // the magnet picks up on the first touch of a stroke and carries after that
        const brush: Brush = b.kind === 'magnet' ? { kind: 'magnet', phase: first ? 'grab' : 'move' } : b;
        post({ type: 'apply', brush, x, y, radius: sizeRef.current });
      },
      onStrokeEnd: () => {
        if (toolRef.current.brush && toolRef.current.brush.kind === 'magnet') post({ type: 'apply', brush: { kind: 'magnet', phase: 'drop' }, x: 0, y: 0, radius: sizeRef.current });
      },
    });
    const handle = (m: FromWorker) => {
      if (m.type === 'ready') {
        r.setTiles(m.tiles, m.kmeta);
        // the life of the map (fights, banners, work and ruins) joins it once it exists
        if (!combat.current) combat.current = new CombatFx(r);
        post({ type: 'speed', value: 1 });
        post({ type: 'laws', laws: lawsRef.current });
        setReady(true);
      } else if (m.type === 'frame') {
        r.applyPatches(m.patches, m.kmeta);
        r.applyFrame(m.units);
        r.setClouds(m.clouds);
        setFireData(m.fires, m.bolts, m.effects);
        if (combat.current) {
          combat.current.setUnits(m.units, m.kmeta);
          combat.current.addEvents(m.fx);
          // the villages under siege get a capture bar
          if (m.stats) combat.current.setCaptures(m.stats);
        }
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
      if (start.mode === 'new') client.post({ type: 'init', seed: start.seed, size: start.size, style: start.style, options: start.options });
      else client.post({ type: 'load', data: start.data });
    });
    return () => {
      dead = true;
      client.destroy();
      if (combat.current) {
        combat.current.destroy();
        combat.current = null;
      }
      r.destroy();
      setFireData(new Int32Array(0), new Float32Array(0), new Float32Array(0));
      sim.current = null;
      rend.current = null;
    };
  }, []);

  // the time of day on the top bar follows the sky on the map
  useEffect(() => {
    const id = setInterval(() => {
      const r = rend.current;
      if (r) setPeriod(periodOf(r.getDay()));
    }, 800);
    return () => clearInterval(id);
  }, []);

  // the frame rate counter, only while it is switched on
  useEffect(() => {
    if (!localSettings.showFps) return;
    const id = setInterval(() => {
      const r = rend.current;
      if (r) setFps(Math.round(r.getFps()));
    }, 500);
    return () => clearInterval(id);
  }, [localSettings.showFps]);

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
            el.style.cssText = 'position:absolute;left:0;top:0;padding:2px 6px;border:2px solid #fff;background:rgba(42,31,45,.8);color:#fff;font:bold 11px "Courier New",monospace;white-space:nowrap;pointer-events:none';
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
    closeMenu();
  };
  const closeMenu = () => {
    setMenu(null);
    setConfirmQuit(false);
  };
  const sendSpeed = (isPaused: boolean, idx: number) => post({ type: 'speed', value: isPaused ? 0 : RUN_SPEEDS[idx] });
  const togglePause = () => {
    const p = !paused;
    setPaused(p);
    sendSpeed(p, runIdx);
  };
  const cycleSpeed = () => {
    const i = (runIdx + 1) % RUN_SPEEDS.length;
    setRunIdx(i);
    setPaused(false);
    sendSpeed(false, i);
  };
  // settings from the menu and from the time button share one path: remember them and tell the renderer
  const applySettings = (s: Settings) => {
    setLocalSettings(s);
    saveSettings(s);
    setWindTuning(s);
  };
  const cycleTime = () => {
    const next = TIME_NEXT[localSettings.timeMode];
    applySettings({ ...localSettings, timeMode: next });
    setHudNote('Time: ' + TIME_NAME[next]);
    window.clearTimeout(hudTimer.current);
    hudTimer.current = window.setTimeout(() => setHudNote(''), 2200);
  };
  // a law is remembered in this browser and applies to every world you open
  const toggleLaw = (key: keyof Laws) => {
    const next = { ...laws, [key]: !laws[key] };
    setLaws(next);
    saveLaws(next);
    post({ type: 'laws', laws: next });
  };
  // from the Wars page: end a war, or stop a plot
  const warOp = (op: 'peace' | 'stopplot', a: number, b: number) => post({ type: 'warop', op, a, b });
  const pick = (c: Cat, id: string) => {
    if (id === 'laws') {
      setMenu('laws');
      return;
    }
    setCat(c);
    setToolId(id);
    if (c === 'god') setInfo(null);
  };
  // the buttons of the inspect window: they change the person or the kingdom that was inspected, then show it again
  const edit = (op: EditOp, name?: string) => {
    if (!info) return;
    post({ type: 'edit', op, unit: info.unit, kingdom: info.kingdom, name });
    const at = info;
    window.setTimeout(() => post({ type: 'inspect', x: at.x, y: at.y, req: 1 }), 150);
  };
  const rename = () => {
    if (!info) return;
    const current = stats ? stats.list.filter((k) => k.id === info.kingdom).map((k) => k.name)[0] || '' : '';
    const next = window.prompt('New name for this realm', current);
    if (next) edit('rename', next);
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
  const timeIcon = localSettings.timeMode === 'day' ? sunIcon() : localSettings.timeMode === 'night' ? moonIcon() : autoIcon();
  // a red dot on the Wars button while a war is going on or being plotted
  const warring = stats && ((stats.wars && stats.wars.length > 0) || (stats.plots && stats.plots.length > 0));

  return (
    <div className="game">
      <div ref={host} className="map-host" />
      <div ref={labelBox} style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, overflow: 'hidden', pointerEvents: 'none', zIndex: 1 }} />

      <div className="hud px-panel">
        <button className="px-btn sq" aria-label="Menu" onClick={() => setMenu(menu ? null : 'main')}>
          <img className="ico" src={menuIcon()} alt="" />
        </button>
        <div className="hud-info">
          <div className="hud-year">
            Year {year}
            {period && <span className="period">{period}</span>}
          </div>
          <div className="hud-sub">{hudNote || (stats ? stats.persons + ' people, ' + stats.kingdoms + ' realms' : '...')}</div>
        </div>
        <button className={'px-btn sq' + (paused ? ' on' : '')} aria-label={paused ? 'Resume' : 'Pause'} onClick={togglePause}>
          <img className="ico" src={paused ? playIcon() : pauseIcon()} alt="" />
        </button>
        <button className="px-btn sq" aria-label="Game speed" onClick={cycleSpeed}>
          {RUN_SPEEDS[runIdx]}x
        </button>
        <button className="px-btn sq" aria-label="Time of day" onClick={cycleTime}>
          <img className="ico" src={timeIcon} alt="" />
        </button>
      </div>

      {localSettings.showFps && (
        <div className="px-panel" style={{ position: 'absolute', right: 8, top: 'calc(env(safe-area-inset-top, 0px) + 80px)', padding: '2px 8px', fontSize: 11, zIndex: 6, pointerEvents: 'none' }}>
          {fps} fps
        </div>
      )}

      <div className="toasts">
        {toasts.map((t) => (
          <button key={t.id} className="toast px-panel" onClick={() => jump(t.x, t.y)}>{t.text}</button>
        ))}
      </div>

      {info && <InspectPanel info={info} onClose={() => setInfo(null)} onEdit={(op) => edit(op)} onRename={rename} />}

      {menu && (
        <GameMenu
          menu={menu}
          confirmQuit={confirmQuit}
          note={note}
          stats={stats}
          log={log}
          laws={laws}
          settings={localSettings}
          onTab={(tab) => { setMenu(tab); setConfirmQuit(false); }}
          onClose={closeMenu}
          onJump={jump}
          onSaveSlot={(slot) => post({ type: 'save', slot })}
          onSaveAndQuit={saveAndQuit}
          onAskQuit={setConfirmQuit}
          onQuit={onExit}
          onToggleLaw={toggleLaw}
          onSettings={applySettings}
          onWarOp={warOp}
        />
      )}

      <div className="dock px-panel">
        <div className="tabs-row">
          {CATS.map((c) => (
            <button key={c} className={'px-btn' + (cat === c ? ' on' : '')} onClick={() => pick(c, tools[c][0].id)}>{CAT_LABEL[c]}</button>
          ))}
          <button className="px-btn" onClick={() => setMenu('kingdoms')}>Realms</button>
          <button className="px-btn sq" aria-label="Wars" onClick={() => setMenu('wars')} style={{ position: 'relative' }}>
            <PixelIcon name="swords" size={18} />
            {warring && <span style={{ position: 'absolute', top: 2, right: 2, width: 6, height: 6, background: '#d23a3a', border: '1px solid #2a1f2d' }} />}
          </button>
        </div>
        <div className="tools">
          {cat !== 'god' && cat !== 'influence' && (
            <button className="px-btn tool" aria-label={'Brush size: ' + BRUSH_NAME[size]} onClick={() => setSize((size + 1) % BRUSH_SIZES.length)}>
              <span className="brush-dot">
                <i style={{ width: BRUSH_DOT[size], height: BRUSH_DOT[size] }} />
              </span>
              <span>{BRUSH_NAME[size]}</span>
            </button>
          )}
          {cat === 'influence' && toolId === 'magnet' && (
            <button className="px-btn tool" aria-label={'Magnet reach: ' + BRUSH_NAME[size]} onClick={() => setSize((size + 1) % BRUSH_SIZES.length)}>
              <span className="brush-dot">
                <i style={{ width: BRUSH_DOT[size], height: BRUSH_DOT[size] }} />
              </span>
              <span>{BRUSH_NAME[size]}</span>
            </button>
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
