import { useState } from 'react';
import type { CSSProperties } from 'react';
import { TRAITS, GENES, PERCENT_STATS } from '../shared/traits';
import type { StatKey } from '../shared/traits';
import type { EditOp, UnitView } from '../shared/protocol';
import { PixelIcon } from './pixelIcons';
import { IconButton } from './wbWindow';

// The tab of the creature window that shows what a person is made of: the traits as icons (green rim for a good one, red for a bad one, grey for neither),
// and the eight genes with their level. Tap an icon to read what it is; the card with the words is under the icons.
// The powers of the god are here too: a trait that is read can be removed, a gene can be raised or lowered by a level, and the Add button opens every trait the person does not have, to give one of them
// (a person who has the opposite trait loses it). The lifespan follows the change, as it does for a child (see editTraits in sim/edit.ts).
// The tiles are raised like every button (the bevel of theme.ts), and the one that is read is lit with a ring. Its colors are those of the palette of docs/art-bible.md.
const STAT_NAMES: Record<StatKey, string> = {
  damage: 'damage',
  speed: 'speed',
  health: 'toughness',
  lifespan: 'lifespan',
  fertility: 'fertility',
  work: 'work speed',
  learn: 'learning',
  rule: 'ruling',
  diplomacy: 'diplomacy',
  happy: 'happiness',
  aura: 'mood of those nearby',
  luck: 'luck',
};

const ROMAN = ['-', 'I', 'II', 'III'];

function effectText(effects: Partial<Record<StatKey, number>>): string[] {
  return (Object.keys(effects) as StatKey[]).map((k) => {
    const v = effects[k] as number;
    return (v > 0 ? '+' : '') + v + (PERCENT_STATS.indexOf(k) >= 0 ? '%' : '') + ' ' + STAT_NAMES[k];
  });
}

function rim(tone: number): string {
  return tone > 0 ? '#4f8a2f' : tone < 0 ? '#c2392b' : '#6b6b78';
}

function tile(color: string, on: boolean, dim: boolean): CSSProperties {
  return {
    minWidth: 56,
    height: 56,
    padding: 0,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    background: 'var(--wb-paper-dark)',
    border: '3px solid ' + color,
    boxShadow: on ? 'var(--bv-pressed, none), 0 0 0 3px var(--wb-accent)' : 'var(--bv-raised, none)',
    opacity: dim ? 0.45 : 1,
    cursor: 'pointer',
    color: 'var(--wb-num)',
    fontWeight: 'bold',
    fontSize: 'var(--fs-s, 12px)',
    fontFamily: "var(--font-label, 'Courier New', monospace)",
  };
}

const grid: CSSProperties = { display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 8 };
const heading: CSSProperties = { fontWeight: 'bold', color: 'var(--wb-ink)' };
const headRow: CSSProperties = { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 };

export function TraitsTab({ view, onEdit }: { view: UnitView; onEdit: (op: EditOp, arg?: string) => void }) {
  // what is picked: 't' and a number for a trait the person has, 'g' for a gene, 'n' for a trait that could be given
  const [pick, setPick] = useState('');
  const [adding, setAdding] = useState(false);
  const traitIds = view.traits || [];
  const genes = view.genes || [];
  const others = TRAITS.filter((t) => traitIds.indexOf(t.id) < 0);
  let card: string[] = [];
  let cardTitle = '';
  let action: 'remove' | 'give' | 'gene' | '' = '';
  const num = +pick.slice(1);
  if (pick.startsWith('t') || pick.startsWith('n')) {
    const t = TRAITS[num];
    if (t) {
      cardTitle = t.name;
      card = [t.text];
      const fx = effectText(t.effects);
      if (fx.length > 0) card.push(fx.join(', '));
      card.push((t.tone > 0 ? 'A good trait' : t.tone < 0 ? 'A bad trait' : 'Neither good nor bad') + ' of the ' + t.group + (t.opposite >= 0 ? '. Opposite: ' + TRAITS[t.opposite].name : ''));
      action = pick.startsWith('t') ? 'remove' : 'give';
    }
  } else if (pick.startsWith('g')) {
    const g = GENES[num];
    if (g) {
      const level = genes[g.id] || 0;
      cardTitle = g.name + (level > 0 ? ' ' + ROMAN[level] : '');
      card = [g.text];
      const stat = g.stat;
      if (stat !== null) card.push('Level 1, 2, 3: ' + g.steps.slice(1).map((s) => '+' + s + '%').join(', ') + ' ' + STAT_NAMES[stat]);
      else if (g.id === 6) card.push('Level 1, 2, 3: ' + g.steps.slice(1).map((s) => '+' + s).join(', ') + ' points on the chance that a gene changes at a birth');
      else card.push('Level 1, 2, 3: ' + g.steps.slice(1).map((s) => '-' + s + '%').join(', ') + ' on the effect of every other gene');
      card.push(level > 0 ? 'This person has level ' + level + ' of 3' : 'This person does not have it');
      action = 'gene';
    }
  }
  const level = pick.startsWith('g') ? genes[num] || 0 : 0;
  // after an order the window is refreshed by the screen; a trait that was given or taken is no longer the one that is read
  const give = () => {
    onEdit('givetrait', String(num));
    setPick('t' + num);
  };
  const remove = () => {
    onEdit('taketrait', String(num));
    setPick('');
  };
  return (
    <>
      <div style={headRow}>
        <div style={heading}>Traits</div>
        <IconButton icon="star" label={adding ? 'Close the list of traits' : 'Give a trait'} text={adding ? 'Close' : 'Add'} onClick={() => setAdding(!adding)} />
      </div>
      {traitIds.length === 0 && <div className="wb-text">No marked traits.</div>}
      <div style={grid}>
        {traitIds.map((id) => (
          <button key={id} style={tile(rim(TRAITS[id].tone), pick === 't' + id, false)} aria-label={TRAITS[id].name} title={TRAITS[id].name} onClick={() => setPick(pick === 't' + id ? '' : 't' + id)}>
            <PixelIcon name={'trait' + id} size={27} />
          </button>
        ))}
      </div>
      {adding && (
        <>
          <div style={heading}>Give a trait</div>
          <div style={grid}>
            {others.map((t) => (
              <button key={t.id} style={tile(rim(t.tone), pick === 'n' + t.id, false)} aria-label={t.name} title={t.name} onClick={() => setPick(pick === 'n' + t.id ? '' : 'n' + t.id)}>
                <PixelIcon name={'trait' + t.id} size={27} />
              </button>
            ))}
          </div>
        </>
      )}
      <div style={heading}>Genes</div>
      <div style={grid}>
        {GENES.map((g) => {
          const lv = genes[g.id] || 0;
          return (
            <button key={g.id} style={tile('var(--wb-paper-line)', pick === 'g' + g.id, lv === 0)} aria-label={g.name} title={g.name} onClick={() => setPick(pick === 'g' + g.id ? '' : 'g' + g.id)}>
              <PixelIcon name={'gene' + g.id} size={27} />
              <span>{ROMAN[lv]}</span>
            </button>
          );
        })}
      </div>
      {card.length > 0 && (
        <div className="wb-lines">
          <div className="wb-text" style={{ fontWeight: 'bold' }}>{cardTitle}</div>
          {card.map((line, i) => <div key={i} className="wb-text">{line}</div>)}
          <div className="wb-btnrow">
            {action === 'give' && <IconButton icon="star" label="Give this trait" text="Give" onClick={give} />}
            {action === 'remove' && <IconButton icon="skull" label="Take this trait away" text="Remove" danger onClick={remove} />}
            {action === 'gene' && level < 3 && <IconButton icon="bolt" label="Raise the gene one level" text="+1" onClick={() => onEdit('geneup', String(num))} />}
            {action === 'gene' && level > 0 && <IconButton icon="dagger" label="Lower the gene one level" text="-1" danger onClick={() => onEdit('genedown', String(num))} />}
          </div>
        </div>
      )}
      {view.founder && <div className="wb-text">Placed by the god, or from an old save: its ancestry is not known.</div>}
    </>
  );
}
