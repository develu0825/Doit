import { describe, expect, it } from 'vitest';
import { DEFAULT_DESK, DRINKS, LAPTOPS, isDrinkId, isLaptopId, normalizeDesk } from './desk';

describe('desk', () => {
  it('has 7 unique laptops and drinks', () => {
    expect(LAPTOPS).toHaveLength(7);
    expect(DRINKS).toHaveLength(7);
    expect(new Set(LAPTOPS.map((l) => l.id)).size).toBe(7);
    expect(new Set(DRINKS.map((d) => d.id)).size).toBe(7);
  });

  it('validates ids', () => {
    expect(isLaptopId('gaming')).toBe(true);
    expect(isLaptopId('bubbleTea')).toBe(false);
    expect(isLaptopId(3)).toBe(false);
    expect(isDrinkId('bubbleTea')).toBe(true);
    expect(isDrinkId('toString')).toBe(false);
  });

  it('falls back to defaults', () => {
    expect(normalizeDesk(undefined)).toEqual(DEFAULT_DESK);
    expect(normalizeDesk({ laptop: 'mint', drink: 'nope' })).toEqual({ laptop: 'mint', drink: DEFAULT_DESK.drink });
    expect(normalizeDesk({ laptop: 'gaming', drink: 'lemonade' })).toEqual({ laptop: 'gaming', drink: 'lemonade' });
  });
});
