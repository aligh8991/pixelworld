import { describe, it, expect } from 'vitest';
import { ROLE, WEAPON, TIER, gearWeapon, gearTier } from '../src/shared/look';
import { spawnUnit } from '../src/sim/units';
import { applyEdit } from '../src/sim/edit';
import { attackOf, takenOf, weaponOfLook } from '../src/sim/arms';
import { frameGear, gearBits } from '../src/sim/gear';
import { exportLoadouts, importLoadouts } from '../src/sim/loadout';
import { flatWorld } from './helpers';

// one grown-up with no kingdom (so the metal of the kingdom is wood), on a flat world
function person() {
  const w = flatWorld(32);
  const i = spawnUnit(w, 0, 10, 10, -1, 30);
  const order = (op: 'setweapon' | 'setmetal' | 'gearreset', n?: number) => applyEdit(w, { op, unit: i, kingdom: -1, name: n === undefined ? undefined : String(n) });
  return { w, i, order };
}

describe('the powers of the god over equipment', () => {
  it('a handed weapon and metal change how hard he hits and how much he takes', () => {
    const { w, i, order } = person();
    order('setweapon', WEAPON.MACE);
    expect(attackOf(w, i)).toBeCloseTo(1.2, 5);
    order('setweapon', WEAPON.BOW);
    expect(attackOf(w, i)).toBeCloseTo(0.85, 5);
    order('setmetal', TIER.IRON);
    expect(attackOf(w, i)).toBeCloseTo(0.85 * 1.25, 5);
    expect(takenOf(w, i)).toBeCloseTo(0.46, 5);
  });

  it('shows in the gear of a soldier', () => {
    const { w, i, order } = person();
    order('setweapon', WEAPON.SPEAR);
    order('setmetal', TIER.COPPER);
    const gear = gearBits(w, i, frameGear(w), ROLE.SOLDIER);
    expect(gearWeapon(gear)).toBe(WEAPON.SPEAR);
    expect(gearTier(gear)).toBe(TIER.COPPER);
  });

  it('taking it back returns the weapon of the look and the metal of the kingdom', () => {
    const { w, i, order } = person();
    const plain = attackOf(w, i);
    order('setweapon', WEAPON.MACE);
    order('setmetal', TIER.IRON);
    order('gearreset');
    expect(attackOf(w, i)).toBeCloseTo(plain, 5);
    expect(gearWeapon(gearBits(w, i, frameGear(w), ROLE.SOLDIER))).toBe(weaponOfLook(w.units.look[i]));
  });

  it('ignores a number that is not a weapon or a metal', () => {
    const { w, i, order } = person();
    const plain = attackOf(w, i);
    order('setweapon', 9);
    order('setmetal', 7);
    expect(attackOf(w, i)).toBeCloseTo(plain, 5);
  });

  it('is saved with the world and comes back', () => {
    const { w, i, order } = person();
    order('setweapon', WEAPON.CROSSBOW);
    order('setmetal', TIER.IRON);
    const saved = exportLoadouts(w);
    expect(saved.length).toBe(1);
    importLoadouts(w, []);
    expect(attackOf(w, i)).not.toBeCloseTo(0.95 * 1.25, 5);
    importLoadouts(w, saved);
    expect(attackOf(w, i)).toBeCloseTo(0.95 * 1.25, 5);
  });
});
