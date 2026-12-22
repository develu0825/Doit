import { describe, expect, it } from 'vitest';
import { ACTS, ACT_MS, actFits, isActId, liveAct } from './acts';

describe('acts', () => {
  it('has unique ids and keys that do not clash with text emotes (1-6)', () => {
    expect(new Set(ACTS.map((a) => a.id)).size).toBe(ACTS.length);
    expect(new Set(ACTS.map((a) => a.key)).size).toBe(ACTS.length);
    for (const a of ACTS) expect(['1', '2', '3', '4', '5', '6']).not.toContain(a.key);
  });

  it('plays only while fresh and known', () => {
    expect(liveAct({ a: 'dance', at: 1000 }, 1000 + ACT_MS - 1)).toBe('dance');
    expect(liveAct({ a: 'dance', at: 1000 }, 1000 + ACT_MS)).toBeNull();
    expect(liveAct(null, 0)).toBeNull();
    expect(liveAct(undefined, 0)).toBeNull();
    expect(liveAct({ a: 'moonwalk' as never, at: 0 }, 0)).toBeNull();
    expect(isActId('guitar')).toBe(true);
    expect(isActId('sleep')).toBe(false);
  });

  it('allows only seat-friendly acts while seated', () => {
    expect(actFits('dance', 'stand')).toBe(true);
    expect(actFits('dance', 'sit')).toBe(false);
    expect(actFits('cheer', 'sit')).toBe(false);
    expect(actFits('guitar', 'sit')).toBe(true);
    expect(actFits('wave', 'sit')).toBe(true);
    expect(actFits('wave', 'other')).toBe(false);
  });
});
