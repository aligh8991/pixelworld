import type { EditOp, InspectInfo } from '../shared/protocol';

const unitActions: [EditOp, string][] = [['heal', 'Heal'], ['feed', 'Feed'], ['older', '+10 years'], ['younger', '-10 years']];
const realmActions: [EditOp, string][] = [['gift', 'Gift supplies'], ['teach', 'Teach'], ['tax', 'Change taxes']];
const diplomacyActions: [EditOp, string][] = [['war', 'Make war'], ['peace', 'Make peace'], ['ally', 'Ally'], ['unally', 'End alliances'], ['rebel', 'Rebellion']];

export function InspectPanel({ info, onClose, onEdit, onRename }: { info: InspectInfo; onClose: () => void; onEdit: (op: EditOp) => void; onRename: () => void }) {
  const row = { flexWrap: 'wrap' as const, marginTop: 6 };
  const buttons = (actions: [EditOp, string][]) => actions.map(([op, label]) => (
    <button key={op} className={'px-btn' + (op === 'war' || op === 'rebel' || op === 'smite' ? ' danger' : '')} onClick={() => onEdit(op)}>{label}</button>
  ));
  return (
    <div className="inspect px-panel">
      <button className="px-btn sq close" aria-label="Close" onClick={onClose}>x</button>
      <b>{info.title}</b>
      {info.lines.map((line, i) => <div key={i}>{line}</div>)}
      {info.unit >= 0 && <div className="row" style={row}>
        {buttons(unitActions)}
        {info.lines.some((line) => line.startsWith('Lifespan')) && buttons([['longer', 'Longer life'], ['shorter', 'Shorter life']])}
        {buttons([['smite', 'Smite']])}
      </div>}
      {info.kingdom >= 0 && <div className="row" style={row}>
        <button className="px-btn" onClick={onRename}>Rename realm</button>
        {buttons(realmActions)}
      </div>}
      {info.kingdom >= 0 && info.unit < 0 && <div className="row" style={row}>{buttons(diplomacyActions)}</div>}
    </div>
  );
}
