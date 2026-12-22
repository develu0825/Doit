import { describe, expect, it } from 'vitest';
import { levelFromXp, xpToNext } from './progression';

describe('progression', () => {
  it('level 1 needs 60 xp', () => {
    expect(xpToNext(1)).toBe(60);
  });

  it('computes level from total xp', () => {
    expect(levelFromXp(0)).toEqual({ level: 1, xpInLevel: 0, xpNeeded: 60 });
    expect(levelFromXp(59).level).toBe(1);
    expect(levelFromXp(60).level).toBe(2);
    expect(levelFromXp(60 + xpToNext(2)).level).toBe(3);
  });

  it('clamps negative xp', () => {
    expect(levelFromXp(-10).level).toBe(1);
  });
});
