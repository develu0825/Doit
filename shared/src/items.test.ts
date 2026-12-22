import { describe, expect, it } from 'vitest';
import { ITEMS, ITEM_BY_ID, itemBuff, SLOTS } from './items';
import { xpMultiplier } from './progression';

describe('items', () => {
  it('has unique ids and valid slots', () => {
    expect(new Set(ITEMS.map((i) => i.id)).size).toBe(ITEMS.length);
    for (const i of ITEMS) expect(SLOTS).toContain(i.slot);
  });

  it('sums buffs of equipped items and caps through xpMultiplier', () => {
    const all = { hat: 'crown', face: 'headphones', back: 'wings', hand: 'torch' };
    expect(itemBuff(all)).toBeCloseTo(0.18);
    expect(itemBuff({ hat: 'nope' })).toBe(0);
    expect(xpMultiplier({ focusStat: 0, groupSize: 1, itemBuff: 0.5 })).toBeCloseTo(1.2);
    expect(ITEM_BY_ID.crown?.slot).toBe('hat');
  });
});
