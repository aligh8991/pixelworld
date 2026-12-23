import { useCallback, useEffect, useRef, useState } from 'react';
import type { MouseEvent as ReactMouseEvent } from 'react';
import { TILE, KINGDOM_COLORS } from '../shared/constants';
import type { TerrainStyle } from '../shared/constants';
import type { Brush, EditOp, FromWorker, GameEvent, GenOptions, InspectInfo, Laws, SaveData, Stats } from '../shared/protocol';
import { GameRenderer } from '../render/GameRenderer';
import { CombatFx } from '../render/combatFx';
import { SiegeFx } from '../render/siegeFx';
import { LavaFx } from '../render/lavaFx';
import { setFireData } from '../render/weatherFx';
import { setWindTuning } from '../render/windTuning';
import { periodOf } from '../render/sky';
import { SimClient } from './SimClient';
import { putSave } from '../save/storage';
import { resolutionCap, saveSettings } from '../save/settings';
import type { Settings, TimeMode } from '../save/settings';
import { sound } from '../audio/sound';
import type { View } from '../audio/plan';
import { InspectPanel } from './InspectPanel';
import { UnitBar } from './UnitBar';
import { GameMenu } from './GameMenu';
import type { KingdomPeek } from './KingdomsWindow';
import { Dock } from './Dock';
import { Hud } from './Hud';
import { Toasts, FpsCounter } from './Toasts';
import type { ToastItem } from './Toasts';
import { buildTools, BRUSH_SIZES } from './tools';
import type { Cat, Tool } from './tools';
import { loadLaws, saveLaws } from './lawList';
import { OverlayLayer } from './OverlayLayer';
import type { OverlayHooks } from './OverlayLayer';
import { applyOwnerPatches, nextOverlay, OVERLAY_NAME } from './overlay';
import type { OverlayMode } from './overlay';

export type StartConfig = { mode: 'new'; seed: number; size: number; style: TerrainStyle; options?: GenOptions } | { mode: 'load'; data: SaveData };

// the game speeds you can step through; pause is its own button
const RUN_SPEEDS = [1, 2, 5, 10];
const TOAST_KINDS = ['found', 'fall', 'starve', 'stage', 'predator', 'war', 'peace', 'rebel', 'alliance', 'info', 'discovery'];
const TIME_NEXT: Record<TimeMode, TimeMode> = { auto: 'day', day: 'night', night: 'auto' };
const TIME_NAME: Record<TimeMode, string> = { auto: 'Auto', day: 'Always day', night: 'Always night' };

// The numbers that tell the answers of the simulation apart: 1 is a tap on the map, 2 the refresh of the creature that is shown,
// 3 and 4 the questions of the kingdom window about the ruler and about the capital (its building, with the lines about the realm).
const REQ_TAP = 1;
const REQ_REFRESH = 2;
const REQ_RULER = 3;
const REQ_REALM = 4;

// Text and icons in the windows are drawn without smoothing, so the pixel art stays sharp. The font of the windows is set by the windows themselves (see wbWindow.tsx and type.ts).
// The label of a button that was just pressed fades out under the top bar. Its colors are those of the palette of docs/art-bible.md.
const UI_CSS = `
.wb-win,.wb-win *,.ub-wrap,.ub-wrap *{-webkit-font-smoothing:none;font-smooth:never;text-rendering:optimizeSpeed}
.wb-win svg,.wb-win img,.ub-wrap svg,.ub-wrap img{image-rendering:pixelated}
.btn-tip{position:absolute;left:50%;top:calc(env(safe-area-inset-top,0px) + 80px);transform:translateX(-50%);z-index:30;padding:4px 16px;background:#3a2414;border:4px solid #7a5434;color:#ffd23a;font-weight:bold;font-size:var(--fs-m,14px);font-family:var(--font-body,'Courier New',monospace);white-space:nowrap;pointer-events:none;animation:btntip 1.5s steps(8,end) forwards}
@keyframes btntip{0%{opacity:0}10%{opacity:1}75%{opacity:1}100%{opacity:0}}
`;

export function Game({ start, settings, onExit }: { start: StartConfig; settings: Settings; onExit: () => void }) {
  const host = useRef<HTMLDivElement>(null);
  const labelBox = useRef<HTMLDivElement>(null);
  const rend = useRef<GameRenderer | null>(null);
  const combat = useRef<CombatFx | null>(null);
  const siege = useRef<SiegeFx | null>(null);
  const lava = useRef<LavaFx | null>(null);
  const sim = useRef<SimClient | null>(null);
  const statsRef = useRef<Stats | null>(null);
  // for the map layer (see overlay.ts): the owner of every tile, kept up to date from the frames of the simulation, and a number that goes up whenever it changes
  const ownerRef = useRef<Int16Array | null>(null);
  const ownerVer = useRef(0);
  const ownerSize = useRef(0);
  const overlayHooks = useRef<OverlayHooks>({ rend, owner: ownerRef, version: ownerVer, stats: statsRef, size: ownerSize });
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
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [info, setInfo] = useState<InspectInfo | null>(null);
  // what the kingdom window and the building window asked about: the ruler (a creature) and the capital (a building)
  const [peek, setPeek] = useState<KingdomPeek>({ ruler: null, realm: null });
  // the creature whose full window is open (-1 for none): a tap on a creature shows its bar first, and the window opens from the bar
  const [openId, setOpenId] = useState(-1);
  const [following, setFollowing] = useState(false);
  const [menu, setMenu] = useState<string | null>(null);
  const [confirmQuit, setConfirmQuit] = useState(false);
  const [note, setNote] = useState('');
  const [ready, setReady] = useState(false);
  const [localSettings, setLocalSettings] = useState(settings);
  const [laws, setLaws] = useState<Laws>(loadLaws);
  const [tip, setTip] = useState<{ text: string; n: number } | null>(null);
  // the layer laid over the map (off, kingdoms, villages or borders)
  const [overlay, setOverlay] = useState<OverlayMode>('off');

  const toolRef = useRef<Tool>(tools.god[0]);
  const sizeRef = useRef(1);
  const lawsRef = useRef(laws);
  lawsRef.current = laws;
  const toastId = useRef(1);
  const hudTimer = useRef(0);
  const tipTimer = useRef(0);
  // the creature that is shown (for the answers of the simulation to be matched with), the one the camera follows, and the one that was last asked about
  const infoRef = useRef<InspectInfo | null>(null);
  infoRef.current = info;
  const followRef = useRef(-1);
  const polled = useRef(-1);

  const post = useCallback((m: Parameters<SimClient['post']>[0]) => sim.current?.post(m), []);

  // with no tool picked (an empty name) the hand of the first tab is used: the map is dragged, and a tap inspects
  useEffect(() => {
    toolRef.current = (Object.values(tools).flat().find((t) => t.id === toolId) as Tool | undefined) || tools.god[0];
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
        // a tap on the map ends the following of a creature
        followRef.current = -1;
        setFollowing(false);
        post({ type: 'inspect', x, y, req: REQ_TAP });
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
    // the part of the map on the screen, in tiles, for the sound engine to place what it hears
    const viewOf = (): View => {
      const el = host.current;
      const a = r.tileAt(0, 0);
      const b = r.tileAt(el ? el.clientWidth : 360, el ? el.clientHeight : 640);
      return { x0: a[0], y0: a[1], x1: b[0], y1: b[1] };
    };
    const handle = (m: FromWorker) => {
      if (m.type === 'ready') {
        r.setTiles(m.tiles, m.kmeta);
        // the map layer keeps a copy of who holds each tile, and follows the changes of the frames
        ownerRef.current = Int16Array.from(m.tiles.owner);
        ownerSize.current = m.tiles.size;
        ownerVer.current++;
        // the life of the map (fights, banners, work and ruins), the siege engines and the sparks of the lava join it once it exists
        if (!combat.current) combat.current = new CombatFx(r);
        if (!siege.current) siege.current = new SiegeFx(r);
        if (lava.current) lava.current.destroy();
        lava.current = new LavaFx(r, m.tiles);
        post({ type: 'speed', value: 1 });
        post({ type: 'laws', laws: lawsRef.current });
        setReady(true);
      } else if (m.type === 'frame') {
        r.applyPatches(m.patches, m.kmeta);
        if (ownerRef.current && m.patches.length > 0) {
          applyOwnerPatches(ownerRef.current, m.patches);
          ownerVer.current++;
        }
        r.applyFrame(m.units);
        r.setClouds(m.clouds);
        setFireData(m.fires, m.bolts, m.effects);
        sound.frame({ fx: m.fx, effects: m.effects, bolts: m.bolts, clouds: m.clouds, events: m.events, view: viewOf() });
        // the camera stays on the creature that is followed; when it is not in the frame any more (it died), the following ends
        const f = followRef.current;
        if (f >= 0) {
          let at = -1;
          for (let q = 0; q < m.units.n; q++) {
            if (m.units.id[q] === f) {
              at = q;
              break;
            }
          }
          if (at >= 0) {
            r.centerOn(m.units.x[at], m.units.y[at]);
          } else {
            followRef.current = -1;
            setFollowing(false);
          }
        }
        if (combat.current) {
          combat.current.setUnits(m.units, m.kmeta);
          combat.current.addEvents(m.fx);
          // the villages under siege get a capture bar
          if (m.stats) combat.current.setCaptures(m.stats);
        }
        if (siege.current) siege.current.setEngines(m.engines, m.kmeta);
        setYear(m.year);
        if (m.stats) {
          statsRef.current = m.stats;
          setStats(m.stats);
        }
        if (m.events.length > 0) {
          setLog((l) => l.concat(m.events).slice(-400));
          const fresh = m.events.filter((e) => TOAST_KINDS.indexOf(e.kind) >= 0).slice(0, 3);
          if (fresh.length > 0) {
            const add = fresh.map((e) => ({ id: toastId.current++, kind: e.kind, text: e.text, x: e.x, y: e.y }));
            setToasts((t) => t.concat(add).slice(-3));
            for (const a of add) setTimeout(() => setToasts((t) => t.filter((q) => q.id !== a.id)), 7000);
          }
        }
      } else if (m.type === 'inspect') {
        if (m.req === REQ_REFRESH) {
          // the refresh of the creature that is shown: it counts only while that creature is still the one on the screen, and an empty answer means it has died
          const cur = infoRef.current;
          if (cur && cur.unit >= 0 && cur.unit === polled.current) setInfo(m.info);
        } else if (m.req === REQ_RULER) {
          setPeek((q) => ({ ...q, ruler: m.info }));
        } else if (m.req === REQ_REALM) {
          setPeek((q) => ({ ...q, realm: m.info }));
        } else {
          setInfo(m.info);
        }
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
    sound.start();
    r.init(host.current as HTMLElement, resolutionCap(settings.quality)).then(() => {
      if (dead) return;
      if (start.mode === 'new') client.post({ type: 'init', seed: start.seed, size: start.size, style: start.style, options: start.options });
      else client.post({ type: 'load', data: start.data });
    });
    return () => {
      dead = true;
      sound.stop();
      client.destroy();
      if (combat.current) {
        combat.current.destroy();
        combat.current = null;
      }
      if (siege.current) {
        siege.current.destroy();
        siege.current = null;
      }
      if (lava.current) {
        lava.current.destroy();
        lava.current = null;
      }
      r.destroy();
      setFireData(new Int32Array(0), new Float32Array(0), new Float32Array(0));
      sim.current = null;
      rend.current = null;
      ownerRef.current = null;
    };
  }, []);

  // While a creature is shown, it is asked about twice a second, so its task, bars and mood stay true. The answer is matched to the creature (see the handler above).
  const unitShown = info && info.unit >= 0 ? info.unit : -1;
  useEffect(() => {
    if (unitShown < 0) return;
    const id = setInterval(() => {
      const cur = infoRef.current;
      if (!cur || cur.unit !== unitShown) return;
      polled.current = unitShown;
      post({ type: 'inspect', x: cur.x, y: cur.y, req: REQ_REFRESH, unit: unitShown });
    }, 500);
    return () => clearInterval(id);
  }, [unitShown, post]);

  // another creature on the screen (or none) ends the following of the one before
  useEffect(() => {
    if (followRef.current !== unitShown) {
      followRef.current = -1;
      setFollowing(false);
    }
  }, [unitShown]);

  // the time of day on the top bar follows the sky on the map, and so do the birds, the crickets and the music (a war makes the music dark)
  useEffect(() => {
    const id = setInterval(() => {
      const r = rend.current;
      if (!r) return;
      setPeriod(periodOf(r.getDay()));
      const st = statsRef.current;
      sound.setScene(r.getDay(), !!(st && st.wars && st.wars.length > 0));
    }, 800);
    return () => clearInterval(id);
  }, []);

  // the sound follows the settings: effects, music and volume
  useEffect(() => {
    sound.configure(localSettings);
  }, [localSettings]);

  // the frame rate counter, only while it is switched on
  useEffect(() => {
    if (!localSettings.showFps) return;
    const id = setInterval(() => {
      const r = rend.current;
      if (r) setFps(Math.round(r.getFps()));
    }, 500);
    return () => clearInterval(id);
  }, [localSettings.showFps]);

  // kingdom name labels: shown on the far map, fading out as you zoom in (in the pixel font of the page, see type.ts)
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
            el.style.cssText = 'position:absolute;left:0;top:0;padding:2px 6px;border:2px solid #fff;background:rgba(42,31,45,.8);color:#fff;font-weight:bold;font-size:var(--fs-s,11px);font-family:var(--font-body,"Courier New",monospace);white-space:nowrap;pointer-events:none';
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
    setPeek({ ruler: null, realm: null });
  };
  // closes whatever a tap opened (the bar, the window or the building), and stops following
  const closeInfo = () => {
    setInfo(null);
    setOpenId(-1);
    followRef.current = -1;
    setFollowing(false);
  };
  const toggleFollow = () => {
    if (!info || info.unit < 0) return;
    if (followRef.current === info.unit) {
      followRef.current = -1;
      setFollowing(false);
    } else {
      followRef.current = info.unit;
      setFollowing(true);
    }
  };
  // from the ruler card of a kingdom window or a building window: opens the full window of a creature (the ruler) with no tap on the map and no bar first;
  // the map moves to it, the menu closes, and the simulation is asked for it by its number (as the refresh of a window is), so a neighbour is never taken for it
  const openCreature = (unit: number, x: number, y: number) => {
    rend.current?.centerOn(x, y, 3);
    closeMenu();
    followRef.current = -1;
    setFollowing(false);
    setOpenId(unit);
    post({ type: 'inspect', x, y, req: REQ_TAP, unit });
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
  // settings from the menu and from the time button share one path: remember them and tell the renderer (the sound hears them through localSettings)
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
    if (c === 'god') closeInfo();
  };
  // The buttons of the information windows change the creature or the kingdom that was inspected, then the window is refreshed.
  // A creature is asked for by its number, a building by its tile alone (-2), so the window never jumps to a neighbour and keeps its tab.
  // The name of an order is a new name for a realm, or the number of a trait or gene (see EditOp in protocol.ts).
  const edit = (op: EditOp, name?: string) => {
    if (!info) return;
    post({ type: 'edit', op, unit: info.unit, kingdom: info.kingdom, name });
    const at = info;
    const which = at.unit >= 0 ? at.unit : at.building !== undefined ? -2 : -1;
    window.setTimeout(() => post({ type: 'inspect', x: at.x, y: at.y, req: REQ_TAP, unit: which }), 150);
  };
  const rename = () => {
    if (!info) return;
    const current = stats ? stats.list.filter((k) => k.id === info.kingdom).map((k) => k.name)[0] || '' : '';
    const next = window.prompt('New name for this realm', current);
    if (next) edit('rename', next);
  };
  // the questions of the kingdom window and the building window: about the ruler (a creature, by its number) and about the capital (its building, by its tile); the answers go to the peek
  const askPeek = useCallback((kind: 'ruler' | 'realm', x: number, y: number, unit: number) => {
    post({ type: 'inspect', x, y, req: kind === 'ruler' ? REQ_RULER : REQ_REALM, unit });
  }, [post]);
  // the orders of the kingdom window act on a kingdom by its number, with no creature; the facts of the realm are asked for again after it
  const kingdomEdit = (op: EditOp, kingdom: number, name?: string) => {
    post({ type: 'edit', op, unit: -1, kingdom, name });
    const k = stats ? stats.list.filter((v) => v.id === kingdom)[0] : null;
    if (k) window.setTimeout(() => askPeek('realm', k.x, k.y, -2), 150);
  };
  const kingdomRename = (kingdom: number) => {
    const current = stats ? stats.list.filter((k) => k.id === kingdom).map((k) => k.name)[0] || '' : '';
    const next = window.prompt('New name for this realm', current);
    if (next) kingdomEdit('rename', kingdom, next);
  };
  // the building window uses the same parts as the kingdom window; it only shows information, so it needs the questions and nothing to command (and the way to open the window of the ruler)
  const buildingHooks = { stats, peek, onPeek: askPeek, onEdit: (op: EditOp) => edit(op), onRename: () => rename(), onOpenCreature: openCreature };
  const saveAndQuit = () => {
    if (!ready) {
      onExit();
      return;
    }
    quitAfterSave.current = true;
    setNote('Saving...');
    post({ type: 'save', slot: 'auto' });
  };
  // every button that is pressed shows its name for a moment, since the buttons have no words, and clicks
  const flashLabel = (e: ReactMouseEvent) => {
    const b = (e.target as HTMLElement).closest('button');
    if (!b) return;
    sound.click();
    const text = b.getAttribute('aria-label') || b.getAttribute('title');
    if (!text) return;
    setTip((t) => ({ text, n: (t ? t.n : 0) + 1 }));
    window.clearTimeout(tipTimer.current);
    tipTimer.current = window.setTimeout(() => setTip(null), 1500);
  };
  // a red dot on the Wars button while a war is going on or being plotted
  const warring = !!(stats && ((stats.wars && stats.wars.length > 0) || (stats.plots && stats.plots.length > 0)));
  // a creature that was just tapped is shown as a bar at the bottom; its window is open only after Open was pressed
  const barOnly = !!info && info.unit >= 0 && !!info.view && openId !== info.unit;

  return (
    <div className="game" onClickCapture={flashLabel}>
      <style>{UI_CSS}</style>
      <div ref={host} className="map-host" />
      <OverlayLayer mode={overlay} hooks={overlayHooks.current} />
      <div ref={labelBox} style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, overflow: 'hidden', pointerEvents: 'none', zIndex: 1 }} />

      <Hud
        year={year}
        period={period}
        sub={hudNote || (stats ? stats.persons + ' people, ' + stats.kingdoms + ' realms' : '...')}
        paused={paused}
        speed={RUN_SPEEDS[runIdx]}
        timeMode={localSettings.timeMode}
        onMenu={() => setMenu(menu ? null : 'main')}
        onPause={togglePause}
        onSpeed={cycleSpeed}
        onTime={cycleTime}
      />

      {tip && <div key={tip.n} className="btn-tip">{tip.text}</div>}

      {localSettings.showFps && <FpsCounter fps={fps} />}

      <Toasts toasts={toasts} kingdoms={stats ? stats.list : []} onJump={jump} />

      {info && info.view && barOnly && <UnitBar info={info} view={info.view} following={following} onOpen={() => setOpenId(info.unit)} onFollow={toggleFollow} onClose={closeInfo} />}
      {info && !barOnly && <InspectPanel info={info} stats={stats} hooks={buildingHooks} onClose={closeInfo} onEdit={(op, arg) => edit(op, arg)} onRename={rename} onJump={jump} />}

      {menu && (
        <GameMenu
          menu={menu}
          confirmQuit={confirmQuit}
          note={note}
          stats={stats}
          log={log}
          laws={laws}
          settings={localSettings}
          peek={peek}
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
          onPeek={askPeek}
          onKingdomEdit={kingdomEdit}
          onKingdomRename={kingdomRename}
          onOpenCreature={openCreature}
        />
      )}

      <Dock
        tools={tools}
        cat={cat}
        toolId={toolId}
        size={size}
        warring={warring}
        layer={OVERLAY_NAME[nextOverlay(overlay)]}
        layerOn={overlay !== 'off'}
        onPick={pick}
        onSize={() => setSize((size + 1) % BRUSH_SIZES.length)}
        onRealms={() => setMenu('kingdoms')}
        onWars={() => setMenu('wars')}
        onLaws={() => setMenu('laws')}
        onLayer={() => setOverlay(nextOverlay(overlay))}
      />
      {!ready && <div className="loading">Shaping the world...</div>}
    </div>
  );
}
