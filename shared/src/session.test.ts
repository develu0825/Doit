import { describe, expect, it } from 'vitest';
import { computeCredit, dateKeyKST, FOCUS_CHECK_GRACE_SEC, isFocusCheckDue } from './session';
import { DAILY_CAP_SEC } from './progression';

const T0 = Date.UTC(2026, 11, 22, 3, 0, 0); // 12:00 KST
const sec = (s: number) => s * 1000;
const farFocus = T0 + sec(3600);

describe('computeCredit', () => {
  it('credits the gap since last beat', () => {
    expect(computeCredit({ lastBeatMs: T0, nowMs: T0 + sec(60), focusCheckAtMs: farFocus, dailyUsedSec: 0 })).toEqual({
      creditSec: 60,
      focusMissed: false,
    });
  });

  it('caps a long gap at 150s', () => {
    const r = computeCredit({ lastBeatMs: T0, nowMs: T0 + sec(600), focusCheckAtMs: farFocus, dailyUsedSec: 0 });
    expect(r.creditSec).toBe(150);
  });

  it('never goes negative', () => {
    const r = computeCredit({ lastBeatMs: T0, nowMs: T0 - sec(5), focusCheckAtMs: farFocus, dailyUsedSec: 0 });
    expect(r.creditSec).toBe(0);
  });

  it('respects the daily cap', () => {
    const r = computeCredit({ lastBeatMs: T0, nowMs: T0 + sec(60), focusCheckAtMs: farFocus, dailyUsedSec: DAILY_CAP_SEC - 10 });
    expect(r.creditSec).toBe(10);
  });

  it('stops crediting at the focus check when it was missed', () => {
    const focusAt = T0 + sec(30);
    const now = focusAt + sec(FOCUS_CHECK_GRACE_SEC + 1);
    const r = computeCredit({ lastBeatMs: T0, nowMs: now, focusCheckAtMs: focusAt, dailyUsedSec: 0 });
    expect(r).toEqual({ creditSec: 30, focusMissed: true });
  });

  it('keeps crediting within the grace window', () => {
    const focusAt = T0 + sec(30);
    const r = computeCredit({ lastBeatMs: T0, nowMs: T0 + sec(60), focusCheckAtMs: focusAt, dailyUsedSec: 0 });
    expect(r).toEqual({ creditSec: 60, focusMissed: false });
  });
});

describe('isFocusCheckDue', () => {
  it('is due only between check time and grace end', () => {
    expect(isFocusCheckDue(T0 - 1, T0)).toBe(false);
    expect(isFocusCheckDue(T0, T0)).toBe(true);
    expect(isFocusCheckDue(T0 + sec(FOCUS_CHECK_GRACE_SEC) + 1, T0)).toBe(false);
  });
});

describe('dateKeyKST', () => {
  it('uses Korean midnight as the day boundary', () => {
    expect(dateKeyKST(Date.UTC(2026, 11, 22, 14, 59))).toBe('20261222'); // 23:59 KST
    expect(dateKeyKST(Date.UTC(2026, 11, 22, 15, 0))).toBe('20261223'); // 00:00 KST
  });
});
