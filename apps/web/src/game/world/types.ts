export type Facing = 'pc' | 'pr' | 'nc' | 'nr';

/** 공부(작업) 자리: 의자 위치 + 바라보는 방향 (책상은 바라보는 쪽 한 칸) */
export interface Seat {
  id: string;
  zone: string;
  col: number;
  row: number;
  facing: Facing;
  /** 2층 쉼터 자리의 자세: 소파에 눕기, 빈백에 기대기 (없으면 책상에 엎드리기) */
  rest?: 'lie' | 'lean';
}

export interface WorldMap {
  cols: number;
  rows: number;
  blocked: boolean[][];
  /** 칸별 바닥 높이 (월드 유닛). 2층 다락과 계단 */
  heights: number[][];
  seats: Seat[];
  spawn: { col: number; row: number };
}

export const FACING_DELTA: Record<Facing, [number, number]> = { pc: [1, 0], pr: [0, 1], nc: [-1, 0], nr: [0, -1] };

/** 한 번에 오르내릴 수 있는 높이 차 (계단 한 칸) */
export const STEP_HEIGHT = 12;
