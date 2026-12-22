import { FACING_DELTA, type Facing, type Seat, type WorldMap } from './types';

/**
 * 하나의 큰 카페 (안이 보이게 앞벽을 뗀 디오라마).
 * col+ = 화면 오른쪽 아래, row+ = 왼쪽 아래. 뒷벽 두 개는 col=0 쪽(창문), row=0 쪽(카운터).
 */
export const CAFE_COLS = 18;
export const CAFE_ROWS = 14;

export interface Furniture {
  kind: 'counter' | 'bar' | 'table' | 'round' | 'sofa' | 'armchair' | 'coffeeTable' | 'plant' | 'floorLamp' | 'shelf';
  col: number;
  row: number;
  w: number;
  d: number;
  facing?: Facing;
}

export interface CafeMap extends WorldMap {
  furniture: Furniture[];
  rugs: { col: number; row: number; w: number; d: number; color: number; border: number }[];
  laptops: { col: number; row: number; facing: Facing }[];
  pendants: { col: number; row: number }[];
  barista: { col: number; row: number };
}

export const ZONE_NAMES: Record<string, string> = {
  window: '창가 바',
  table: '큰 테이블',
  duo: '2인석',
  sofa: '소파',
};

export function buildCafe(): CafeMap {
  const cols = CAFE_COLS;
  const rows = CAFE_ROWS;
  const blocked = Array.from({ length: rows }, () => Array<boolean>(cols).fill(false));
  const furniture: Furniture[] = [];
  const seats: Seat[] = [];
  const laptops: CafeMap['laptops'] = [];

  const block = (c: number, r: number, w = 1, d = 1) => {
    for (let y = r; y < r + d; y++) for (let x = c; x < c + w; x++) if (blocked[y]?.[x] !== undefined) blocked[y]![x] = true;
  };
  const place = (f: Furniture, solid = true) => {
    furniture.push(f);
    if (solid) block(f.col, f.row, f.w, f.d);
  };
  const seat = (zone: string, col: number, row: number, facing: Facing, laptop = true) => {
    seats.push({ id: `${zone}-${seats.length}`, zone, col, row, facing });
    const [dc, dr] = FACING_DELTA[facing];
    if (laptop) laptops.push({ col: col + dc, row: row + dr, facing });
  };

  // 카운터 (오른쪽 뒷벽 앞) + 바리스타
  place({ kind: 'counter', col: 9, row: 1, w: 8, d: 1 });
  block(9, 0, 8, 1); // 카운터 뒤 공간
  place({ kind: 'shelf', col: 2, row: 0, w: 5, d: 1 });

  // 창가 바 테이블 (왼쪽 뒷벽 창문 앞)
  place({ kind: 'bar', col: 0, row: 2, w: 1, d: 9 });
  for (const r of [3, 5, 7, 9]) seat('window', 1, r, 'nc');

  // 큰 공용 테이블
  place({ kind: 'table', col: 6, row: 6, w: 6, d: 2 });
  for (let c = 6; c < 12; c++) {
    seat('table', c, 5, 'pr');
    seat('table', c, 8, 'nr');
  }

  // 2인석
  place({ kind: 'round', col: 14, row: 5, w: 1, d: 1 });
  seat('duo', 14, 6, 'nr');
  seat('duo', 15, 5, 'nc', false);
  place({ kind: 'round', col: 4, row: 11, w: 1, d: 1 });
  seat('duo', 4, 12, 'nr');
  seat('duo', 5, 11, 'nc', false);

  // 소파 코너: 소파·안락의자 칸이 곧 자리
  place({ kind: 'coffeeTable', col: 13, row: 10, w: 3, d: 1 });
  place({ kind: 'sofa', col: 13, row: 11, w: 3, d: 1, facing: 'nr' }, false);
  for (const c of [13, 14, 15]) seat('sofa', c, 11, 'nr', c === 14);
  place({ kind: 'armchair', col: 16, row: 10, w: 1, d: 1, facing: 'nc' }, false);
  seat('sofa', 16, 10, 'nc', false);

  // 화분, 조명
  for (const [c, r] of [[1, 1], [17, 3], [8, 12], [17, 8], [0, 12]] as const) place({ kind: 'plant', col: c, row: r, w: 1, d: 1 });
  place({ kind: 'floorLamp', col: 17, row: 11, w: 1, d: 1 });

  return {
    cols,
    rows,
    blocked,
    seats,
    furniture,
    laptops,
    rugs: [
      { col: 5, row: 4, w: 8, d: 6, color: 0xd9a07a, border: 0xb8643f },
      { col: 12, row: 9, w: 5, d: 4, color: 0x8f7bb8, border: 0x6a5694 },
    ],
    pendants: [{ col: 7, row: 7 }, { col: 9, row: 7 }, { col: 11, row: 7 }],
    barista: { col: 12.5, row: 0.5 },
    spawn: { col: 9, row: 11 },
  };
}
