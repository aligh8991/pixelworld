import { useState } from 'react';
import type { EditOp, GameEvent, Laws, Stats } from '../shared/protocol';
import type { Settings } from '../save/settings';
import { getSave, deleteSave } from '../save/storage';
import { WbWindow } from './wbWindow';
import type { WbTab } from './wbWindow';
import { MENU_CSS, MSection, MToggle, MenuSettings, HistoryList } from './MenuPanels';
import { KingdomList, KingdomWindow, groupKingdoms } from './KingdomsWindow';
import type { KingdomPeek } from './KingdomsWindow';
import { WarsPanel } from './WarsPanel';
import { LAW_LIST, LAW_GROUPS } from './lawList';

// The menu is a pop-up window in the frame of the game: its tabs are the game menu, the history, the saves and the settings.
// The kingdoms list, the wars page and the laws have their own buttons on the dock, so they are windows of their own with a single tab.
// A kingdom that is tapped in the list opens a window of its own over the list, with its villages; a village tapped in that window shows its details there.
// The orders of that window (rename, gift, teach, taxes and the diplomacy) and what it asks about the ruler come from the screen (see Game.tsx).
// The laws are in sections (nature, life, kingdoms, war), one switch to a law, as in the laws screen of WorldBox.
const TABS: WbTab[] = [
  { id: 'main', icon: 'door', label: 'Menu' },
  { id: 'history', icon: 'book', label: 'History' },
  { id: 'save', icon: 'disk', label: 'Save' },
  { id: 'settings', icon: 'gear', label: 'Settings' },
];
const MENU_LABEL: Record<string, string> = { main: 'Menu', kingdoms: 'Kingdoms', wars: '', history: 'History', save: 'Save', laws: 'Laws', settings: 'Settings' };

export interface GameMenuProps {
  menu: string;
  confirmQuit: boolean;
  note: string;
  stats: Stats | null;
  log: GameEvent[];
  laws: Laws;
  settings: Settings;
  peek: KingdomPeek;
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
  onPeek: (kind: 'ruler' | 'realm', x: number, y: number, unit: number) => void;
  onKingdomEdit: (op: EditOp, kingdom: number) => void;
  onKingdomRename: (kingdom: number) => void;
  onOpenCreature: (unit: number, x: number, y: number) => void;
}

export function GameMenu(p: GameMenuProps) {
  const menu = p.menu;
  const own = menu === 'kingdoms' || menu === 'wars' || menu === 'laws';
  const ownTab: WbTab = menu === 'wars' ? { id: 'wars', icon: 'swords', label: 'Wars' } : menu === 'laws' ? { id: 'laws', icon: 'scales', label: 'Laws' } : { id: 'kingdoms', icon: 'crown', label: 'Kingdoms' };
  const tabs: WbTab[] = own ? [ownTab] : TABS;
  const [deleteNote, setDeleteNote] = useState('');
  // the kingdom whose window is open, and the village shown in it
  const [openKingdom, setOpenKingdom] = useState<number | null>(null);
  const [openVillage, setOpenVillage] = useState<number | null>(null);
  const groups = groupKingdoms(p.stats ? p.stats.list : []);
  const selected = openKingdom === null ? null : groups.filter((g) => g.id === openKingdom)[0] || null;
  const closeKingdom = () => {
    setOpenKingdom(null);
    setOpenVillage(null);
  };
  const close = () => {
    closeKingdom();
    p.onClose();
  };
  // a slot is deleted only after the player agrees, and an empty slot is reported as empty
  const deleteSlot = (slot: string) => {
    getSave(slot).then(
      (data) => {
        if (!data) {
          setDeleteNote('Slot ' + slot + ' is empty');
          return;
        }
        if (!window.confirm('Delete the save in slot ' + slot + '? This cannot be undone.')) return;
        deleteSave(slot).then(
          () => setDeleteNote('Deleted slot ' + slot),
          () => setDeleteNote('Could not delete slot ' + slot),
        );
      },
      () => setDeleteNote('Could not read slot ' + slot),
    );
  };
  return (
    <>
      <style>{MENU_CSS}</style>
      <div style={{ position: 'absolute', inset: 0, zIndex: 4, background: 'rgba(0,0,0,.45)' }} onClick={close} />
      <WbWindow title={MENU_LABEL[menu]} titleIcons={menu === 'wars' ? ['swords'] : []} tabs={tabs} tab={menu} onTab={(t) => { closeKingdom(); p.onTab(t); }} onClose={close}>
        {menu === 'main' && (
          <div className="wb-group">
            <button className="wb-btn wide primary" onClick={p.onClose}>Resume</button>
            <button className="wb-btn wide" onClick={p.onSaveAndQuit}>Save and quit</button>
            {!p.confirmQuit && <button className="wb-btn wide danger" onClick={() => p.onAskQuit(true)}>Quit without saving</button>}
            {p.confirmQuit && (
              <div className="wb-group">
                <p className="wb-hint">Everything since your last save is lost. Quit anyway?</p>
                <div className="wb-btnrow">
                  <button className="wb-btn" style={{ flex: 1 }} onClick={() => p.onAskQuit(false)}>Stay</button>
                  <button className="wb-btn danger" style={{ flex: 1 }} onClick={p.onQuit}>Quit</button>
                </div>
              </div>
            )}
            {p.note && <p className="wb-hint">{p.note}</p>}
          </div>
        )}
        {menu === 'kingdoms' && <KingdomList groups={groups} onOpen={(id) => { setOpenKingdom(id); setOpenVillage(null); }} />}
        {menu === 'wars' && <WarsPanel stats={p.stats} onJump={p.onJump} onOp={p.onWarOp} />}
        {menu === 'history' && <HistoryList events={p.log} onJump={p.onJump} />}
        {menu === 'save' && (
          <MSection title="Save your world">
            {['1', '2', '3'].map((s) => (
              <div key={s} className="wb-btnrow">
                <button className="wb-btn" style={{ flex: 1 }} onClick={() => { setDeleteNote(''); p.onSaveSlot(s); }}>Save to slot {s}</button>
                <button className="wb-btn danger" onClick={() => deleteSlot(s)}>Delete</button>
              </div>
            ))}
            {(deleteNote || p.note) && <p className="wb-hint">{deleteNote || p.note}</p>}
          </MSection>
        )}
        {menu === 'laws' && (
          <>
            {LAW_GROUPS.map((g) => (
              <MSection key={g} title={g}>
                {LAW_LIST.filter((l) => l.group === g).map((l) => (
                  <MToggle key={l.key} label={l.label} on={p.laws[l.key] !== false} onClick={() => p.onToggleLaw(l.key)} hint={l.hint} />
                ))}
              </MSection>
            ))}
            <p className="wb-hint">Your choices are remembered in this browser and apply to every world you open.</p>
          </>
        )}
        {menu === 'settings' && <MenuSettings settings={p.settings} onChange={p.onSettings} />}
      </WbWindow>
      {menu === 'kingdoms' && selected && (
        <KingdomWindow
          group={selected}
          village={openVillage}
          hooks={{ stats: p.stats, peek: p.peek, onPeek: p.onPeek, onEdit: p.onKingdomEdit, onRename: p.onKingdomRename, onOpenCreature: p.onOpenCreature }}
          onVillage={setOpenVillage}
          onClose={closeKingdom}
          onJump={p.onJump}
        />
      )}
    </>
  );
}
