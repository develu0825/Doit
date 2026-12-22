/**
 * 반마다 카페가 하나씩 있고 서로 겹치지 않는다. 밖에는 모든 반이 같이 쓰는 광장이 있다.
 * Firestore classes/{id}, RTDB rooms/{id} 의 id 로 쓴다.
 * 3반은 예전부터 모두가 쓰던 'cafe' 를 그대로 써서 기존 데이터가 3반에 남는다.
 */
export const CAFES = [
  { id: 'cafe-2-1', name: '2학년 1반', short: '1반' },
  { id: 'cafe-2-2', name: '2학년 2반', short: '2반' },
  { id: 'cafe', name: '2학년 3반', short: '3반' },
  { id: 'cafe-2-4', name: '2학년 4반', short: '4반' },
] as const;

export type CafeId = (typeof CAFES)[number]['id'];
export type CafeEntry = (typeof CAFES)[number];

/** 모든 반이 같이 쓰는 광장 (RTDB rooms/plaza). 실시간 방 이름일 뿐 Firestore 반 문서는 없다 */
export const PLAZA_ROOM = 'plaza';

export function isCafeId(v: unknown): v is CafeId {
  return typeof v === 'string' && CAFES.some((c) => c.id === v);
}

/** 반 id → 반 정보 (없거나 모르는 id 면 null) */
export function cafeOf(id: string | null | undefined): CafeEntry | null {
  return CAFES.find((c) => c.id === id) ?? null;
}
