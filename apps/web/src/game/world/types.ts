export type Facing = 'pc' | 'pr' | 'nc' | 'nr';

/** 공부(작업) 자리: 의자 위치 + 바라보는 방향 (책상은 바라보는 쪽 한 칸) */
export interface Seat {
  id: string;
  zone: string;
  col: number;
  row: number;
  facing: Facing;
}

export interface WorldMap {
  cols: number;
  rows: number;
  blocked: boolean[][];
  seats: Seat[];
  spawn: { col: number; row: number };
}

export const FACING_DELTA: Record<Facing, [number, number]> = { pc: [1, 0], pr: [0, 1], nc: [-1, 0], nr: [0, -1] };
