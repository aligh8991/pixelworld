import type { EditOp, InspectInfo, Stats } from '../shared/protocol';
import { UnitWindow } from './UnitWindow';
import { BuildingWindow } from './BuildingWindow';

// What a tap opens: a creature gets the creature window; a building (or a ship) gets the building window, whose second tab is its kingdom.
// Plain land opens nothing (the simulation does not inspect it).
export function InspectPanel({ info, stats, onClose, onEdit, onRename, onJump }: { info: InspectInfo; stats: Stats | null; onClose: () => void; onEdit: (op: EditOp) => void; onRename: () => void; onJump: (x: number, y: number) => void }) {
  if (info.unit >= 0 && info.view) {
    return <UnitWindow key={info.unit} info={info} view={info.view} stats={stats} onClose={onClose} onEdit={onEdit} onRename={onRename} onJump={onJump} />;
  }
  return <BuildingWindow info={info} stats={stats} onClose={onClose} onEdit={onEdit} onRename={onRename} onJump={onJump} />;
}
