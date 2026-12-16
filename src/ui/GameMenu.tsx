import type { GameEvent, Laws, Stats } from '../shared/protocol';
import type { Settings } from '../save/settings';
import { KingdomList, HistoryLog, SettingsPanel } from './Panels';
import { WarsPanel } from './WarsPanel';
import { PixelIcon } from './pixelIcons';
import { Section } from './kit';
import { LAW_LIST } from './lawList';

// the realms list and the wars page have their own buttons on the dock, so they are not tabs of the menu
export const MENU_TABS = ['main', 'history', 'save', 'laws', 'settings'];
const MENU_LABEL: Record<string, string> = { main: 'Menu', kingdoms: 'Realms', wars: 'Wars', history: 'History', save: 'Save', laws: 'Laws', settings: 'Settings' };

export interface GameMenuProps {
  menu: string;
  confirmQuit: boolean;
  note: string;
  stats: Stats | null;
  log: GameEvent[];
  laws: Laws;
  settings: Settings;
  onTab: (tab: string) => void;
  onClose: () => void;
  onJump: (x: number, y: number) => void;
  onSaveSlot: (slot: string) => void;
  onSaveAndQuit: () => void;
  onAskQuit: (ask: boolean) => void;
  onQuit: () => void;
  onToggleLaw: (key: keyof Laws) => void;
  onSettings: (s: Settings) => void;
  onWarOp: (op: 'peace' | 'stopplot', a: number, b: number) => void;
}

export function GameMenu(p: GameMenuProps) {
  const menu = p.menu;
  const own = menu === 'kingdoms' || menu === 'wars';
  return (
    <div className="scrim" onClick={(e) => { if (e.target === e.currentTarget) p.onClose(); }}>
      <div className="sheet px-panel">
        <div className="sheet-head">
          <h2 className="sheet-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {menu === 'wars' && <PixelIcon name="swords" size={22} />}
            {menu === 'wars' ? <span className="sr-only" style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>{MENU_LABEL[menu]}</span> : MENU_LABEL[menu]}
          </h2>
          <button className="px-btn sq" aria-label="Close" onClick={p.onClose}>x</button>
        </div>
        {!own && (
          <div className="seg" role="group">
            {MENU_TABS.map((m) => (
              <button key={m} className={'px-btn' + (menu === m ? ' on' : '')} onClick={() => p.onTab(m)}>{MENU_LABEL[m]}</button>
            ))}
          </div>
        )}
        <div className="sheet-body">
          {menu === 'main' && (
            <Section title="Game">
              <button className="px-btn big primary wide" onClick={p.onClose}>Resume</button>
              <button className="px-btn big wide" onClick={p.onSaveAndQuit}>Save and quit</button>
              {!p.confirmQuit && <button className="px-btn big danger wide" onClick={() => p.onAskQuit(true)}>Quit without saving</button>}
              {p.confirmQuit && (
                <div className="stack">
                  <p className="hint">Everything since your last save is lost. Quit anyway?</p>
                  <div className="row">
                    <button className="px-btn big" style={{ flex: 1 }} onClick={() => p.onAskQuit(false)}>Stay</button>
                    <button className="px-btn big danger" style={{ flex: 1 }} onClick={p.onQuit}>Quit</button>
                  </div>
                </div>
              )}
              {p.note && <p className="hint">{p.note}</p>}
            </Section>
          )}
          {menu === 'kingdoms' && <KingdomList list={p.stats ? p.stats.list : []} onJump={p.onJump} />}
          {menu === 'wars' && <WarsPanel stats={p.stats} onJump={p.onJump} onOp={p.onWarOp} />}
          {menu === 'history' && <HistoryLog events={p.log} onJump={p.onJump} />}
          {menu === 'save' && (
            <Section title="Save your world">
              {['1', '2', '3'].map((s) => (
                <button key={s} className="px-btn big wide" onClick={() => p.onSaveSlot(s)}>Save to slot {s}</button>
              ))}
              {p.note && <p className="hint">{p.note}</p>}
            </Section>
          )}
          {menu === 'laws' && (
            <Section title="World laws">
              {LAW_LIST.map((l) => (
                <div key={l.key} className="stack">
                  <button className={'px-btn big wide' + (p.laws[l.key] ? ' on' : '')} onClick={() => p.onToggleLaw(l.key)}>
                    {l.label}: {p.laws[l.key] ? 'On' : 'Off'}
                  </button>
                  <p className="hint">{l.hint}</p>
                </div>
              ))}
              <p className="hint">Your choices are remembered in this browser and apply to every world you open.</p>
            </Section>
          )}
          {menu === 'settings' && <SettingsPanel settings={p.settings} onChange={p.onSettings} />}
        </div>
      </div>
    </div>
  );
}
