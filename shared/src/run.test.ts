import { describe, expect, it } from 'vitest';
import { RUN_REWARD_SEC, advanceRun } from './progression';

const MIN = 60_000;

describe('advanceRun', () => {
  it('gives a point after 3 hours of continuous work', () => {
    let run = null as ReturnType<typeof advanceRun>['run'] | null;
    let now = 0;
    let points = 0;
    for (let i = 0; i < 180; i++) {
      now += MIN;
      const r = advanceRun(run, now, 60);
      run = r.run;
      points += r.points;
    }
    expect(points).toBe(1);
    expect(run!.sec).toBe(0);
  });

  it('keeps the run across a break of up to 30 minutes', () => {
    const a = advanceRun(null, 120 * MIN, 120 * 60);
    const b = advanceRun(a.run, 120 * MIN + 30 * MIN + 60 * MIN, 60 * 60);
    expect(b.points).toBe(1);
  });

  it('resets after a break longer than 30 minutes', () => {
    const a = advanceRun(null, 120 * MIN, 120 * 60);
    const b = advanceRun(a.run, 120 * MIN + 31 * MIN + 60 * MIN, 60 * 60);
    expect(b.points).toBe(0);
    expect(b.run.sec).toBe(3600);
  });

  it('ignores zero credit', () => {
    const a = advanceRun({ sec: RUN_REWARD_SEC - 10, lastAtMs: 0 }, 5 * MIN, 0);
    expect(a.points).toBe(0);
    expect(a.run.sec).toBe(RUN_REWARD_SEC - 10);
  });
});
