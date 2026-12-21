import type { EditOp, InspectInfo, Stats } from '../shared/protocol';
import { UnitWindow } from './UnitWindow';
import { BuildingWindow } from './BuildingWindow';
import type { KingdomHooks } from './KingdomsWindow';

// What a tap opens: a creature gets the creature window; a building (or a ship) gets the building window, whose other tabs are its village and kingdom.
// Plain land opens nothing (the simulation does not inspect it). The orders of the creature window can carry a name or a number (a new name, the number of a trait).
export function InspectPanel({ info, stats, hooks, onClose, onEdit, onRename, onJump }: { info: InspectInfo; stats: Stats | null; hooks: KingdomHooks; onClose: () => void; onEdit: (op: EditOp, arg?: string) => void; onRename: () => void; onJump: (x: number, y: number) => void }) {
  if (info.unit >= 0 && info.view) {
    return <UnitWindow key={info.unit} info={info} view={info.view} stats={stats} onClose={onClose} onEdit={onEdit} onRename={onRename} onJump={onJump} />;
  }
  return <BuildingWindow info={info} stats={stats} hooks={hooks} onClose={onClose} onJump={onJump} />;
}
