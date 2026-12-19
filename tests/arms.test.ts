import { describe, it, expect } from 'vitest';
import type { Kingdom } from '../src/sim/world';
import { armToward, ARM_DX, ARM_DY, streetPlan } from '../src/sim/layout';

describe('the arms of the avenues', () => {
  const kd = { cx: 50, cy: 50 };

  it('name the avenue that a point lies along, east or west when it lies further across, south or north when further down', () => {
    expect(armToward(kd, 70, 52)).toBe(0);
    expect(armToward(kd, 30, 52)).toBe(1);
    expect(armToward(kd, 52, 70)).toBe(2);
    expect(armToward(kd, 52, 30)).toBe(3);
  });

  it('pick east or south on a tie in the east and south, and west or north in the west and north', () => {
    expect(armToward(kd, 60, 60)).toBe(0);
    expect(armToward(kd, 40, 40)).toBe(1);
    expect(armToward(kd, 50, 50)).toBe(0);
  });

  it('step the same way as the first tile of each arm of the street plan', () => {
    const plan = streetPlan(kd as Kingdom, false);
    for (let arm = 0; arm < 4; arm++) {
      const first = plan.find((p) => p[2] === arm) as number[];
      expect([first[0], first[1]]).toEqual([kd.cx + ARM_DX[arm], kd.cy + ARM_DY[arm]]);
    }
  });
});
