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

import { applyStudy, emptyProgress, prevDateKey, statLevelFromMinutes, totalStat, xpMultiplier } from './progression';

describe('applyStudy', () => {
  const base = { subject: 'math' as const, dateKey: '20261222', bonuses: { focusStat: 0, groupSize: 1 } };

  it('grants xp, coins and stat minutes', () => {
    const { next, gain } = applyStudy(emptyProgress(), { ...base, creditSec: 60 });
    expect(next.xp).toBeCloseTo(1);
    expect(next.statXp.logic).toBeCloseTo(1);
    expect(next.coins).toBeCloseTo(1 + 10); // 1분 + 첫날 출석 10
    expect(gain.streakStarted).toBe(true);
    expect(next.streak).toBe(1);
  });

  it('levels up and gives free points', () => {
    const { next, gain } = applyStudy(emptyProgress(), { ...base, creditSec: 60 * 60 });
    expect(next.level).toBe(2);
    expect(gain.levelUps).toBe(1);
    expect(next.freePoints).toBe(3);
  });

  it('continues streak on consecutive days and resets after a gap', () => {
    const day1 = applyStudy(emptyProgress(), { ...base, creditSec: 60 }).next;
    const day2 = applyStudy(day1, { ...base, dateKey: '20261223', creditSec: 60 }).next;
    expect(day2.streak).toBe(2);
    const sameDay = applyStudy(day2, { ...base, dateKey: '20261223', creditSec: 60 });
    expect(sameDay.gain.streakStarted).toBe(false);
    const day5 = applyStudy(day2, { ...base, dateKey: '20261226', creditSec: 60 }).next;
    expect(day5.streak).toBe(1);
  });

  it('is a no-op for zero credit', () => {
    const p = emptyProgress();
    expect(applyStudy(p, { ...base, creditSec: 0 }).next).toBe(p);
  });
});

describe('bonuses and stats', () => {
  it('applies group and focus bonus with caps', () => {
    expect(xpMultiplier({ focusStat: 0, groupSize: 2 })).toBe(1);
    expect(xpMultiplier({ focusStat: 0, groupSize: 3 })).toBeCloseTo(1.2);
    expect(xpMultiplier({ focusStat: 50, groupSize: 1 })).toBeCloseTo(1.2);
    expect(xpMultiplier({ focusStat: 10, groupSize: 1, itemBuff: 0.5 })).toBeCloseTo(1.3);
  });

  it('stat level grows with sqrt of minutes', () => {
    expect(statLevelFromMinutes(9)).toBe(0);
    expect(statLevelFromMinutes(10)).toBe(1);
    expect(statLevelFromMinutes(90)).toBe(3);
    const p = { ...emptyProgress(), statXp: { ...emptyProgress().statXp, logic: 40 }, stats: { ...emptyProgress().stats, logic: 2 } };
    expect(totalStat('logic', p)).toBe(4);
  });

  it('computes previous date across month boundary', () => {
    expect(prevDateKey('20270101')).toBe('20261231');
  });
});
