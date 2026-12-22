import { describe, expect, it } from 'vitest';
import { CAFES, CAFE_ID, PLAZA_ROOM, cafeOf, isCafeId } from './index';

describe('cafes', () => {
  it('has four unique classes, 3반 keeps the old cafe id', () => {
    expect(CAFES).toHaveLength(4);
    expect(new Set(CAFES.map((c) => c.id)).size).toBe(4);
    expect(cafeOf(CAFE_ID)?.short).toBe('3반');
    expect(CAFES.map((c) => c.short)).toEqual(['1반', '2반', '3반', '4반']);
  });

  it('plaza is not a cafe', () => {
    expect(isCafeId(PLAZA_ROOM)).toBe(false);
    expect(CAFES.map((c): string => c.id)).not.toContain(PLAZA_ROOM);
  });

  it('validates ids', () => {
    expect(isCafeId('cafe')).toBe(true);
    expect(isCafeId('cafe-2-4')).toBe(true);
    expect(isCafeId('cafe-2-3')).toBe(false);
    expect(isCafeId('old-class')).toBe(false);
    expect(isCafeId(null)).toBe(false);
    expect(isCafeId(3)).toBe(false);
  });

  it('looks up entries', () => {
    expect(cafeOf('cafe-2-1')).toEqual({ id: 'cafe-2-1', name: '2학년 1반', short: '1반' });
    expect(cafeOf('nope')).toBeNull();
    expect(cafeOf(null)).toBeNull();
    expect(cafeOf(undefined)).toBeNull();
  });
});
