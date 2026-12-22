import { describe, expect, it } from 'vitest';
import { appearanceKey, nicknameKey, normalizeNickname } from './unique';

describe('nicknameKey', () => {
  it('ignores case, spaces and full-width forms', () => {
    expect(nicknameKey('Doit')).toBe(nicknameKey(' d o I T '));
    expect(nicknameKey('ＤＯＩＴ')).toBe(nicknameKey('doit'));
    expect(nicknameKey('철 수')).toBe(nicknameKey('철수'));
    expect(nicknameKey('철​수')).toBe(nicknameKey('철수'));
    expect(nicknameKey('철수')).not.toBe(nicknameKey('영희'));
  });

  it('returns empty for names with only invisible characters', () => {
    expect(normalizeNickname(' ​ㅤ ')).toBe('');
    expect(nicknameKey('   ')).toBe('');
  });

  it('is a safe Firestore document id', () => {
    for (const n of ['a/b', '.', '..', '__x__', '철수', 'a.b_c']) {
      const k = nicknameKey(n);
      expect(k).not.toContain('/');
      expect(k).not.toMatch(/^\.\.?$/);
      expect(k).not.toMatch(/^__.*__$/);
      expect(k.length).toBeGreaterThan(0);
    }
  });

  it('keeps different names apart after encoding', () => {
    expect(nicknameKey('a.b')).not.toBe(nicknameKey('a_b'));
    expect(nicknameKey('a/b')).not.toBe(nicknameKey('ab'));
  });
});

describe('appearanceKey', () => {
  const a = { skin: 1, hair: 2, hairStyle: 'bob' as const, top: 3, bottom: 4, shoes: 1 };

  it('uses only the 6 appearance fields', () => {
    expect(appearanceKey(a)).toBe('1-2-bob-3-4-1');
    expect(appearanceKey({ ...a, extra: 1 } as typeof a)).toBe('1-2-bob-3-4-1');
    expect(appearanceKey({ ...a, top: 4 })).not.toBe(appearanceKey(a));
  });

  it('normalizes invalid values the same way rendering does', () => {
    expect(appearanceKey({ ...a, skin: 99 })).toBe(appearanceKey({ ...a, skin: 0 }));
  });
});
