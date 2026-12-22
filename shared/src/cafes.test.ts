import { describe, expect, it } from 'vitest';
import { CAFES, PLAZA_ROOM, cafeOf, isCafeId } from './index';

describe('cafes', () => {
  it('has four unique classes with the same id convention', () => {
    expect(CAFES).toHaveLength(4);
    expect(new Set(CAFES.map((c) => c.id)).size).toBe(4);
    expect(cafeOf('cafe-2-3')?.short).toBe('3반');
    expect(CAFES.map((c) => c.id)).toEqual(['cafe-2-1', 'cafe-2-2', 'cafe-2-3', 'cafe-2-4']);
    expect(CAFES.map((c) => c.short)).toEqual(['1반', '2반', '3반', '4반']);
  });

  it('plaza is not a cafe', () => {
    expect(isCafeId(PLAZA_ROOM)).toBe(false);
    expect(CAFES.map((c): string => c.id)).not.toContain(PLAZA_ROOM);
  });

  it('validates ids', () => {
    expect(isCafeId('cafe-2-3')).toBe(true);
    expect(isCafeId('cafe-2-4')).toBe(true);
    expect(isCafeId('cafe')).toBe(false);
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
