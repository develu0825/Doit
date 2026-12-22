import type { Facing, Seat, WorldMap } from './types';

/**
 * 카페 디오라마 (앞벽을 뗀 방). col+ = 화면 오른쪽 아래, row+ = 왼쪽 아래.
 * 뒷벽 두 개: col=0 쪽(창문), row=0 쪽(카운터/책장).
 * 1층은 카페, 2층은 라운지. 앞쪽 칸막이에 난 계단으로 오르내린다.
 */

export interface Furniture {
  kind: 'counter' | 'bar' | 'table' | 'round' | 'sofa' | 'armchair' | 'coffeeTable' | 'plant' | 'floorLamp' | 'shelf' | 'bookcase' | 'credenza' | 'daybed' | 'beanbag';
  col: number;
  row: number;
  w: number;
  d: number;
  facing?: Facing;
}

export type Floor = 1 | 2;

export interface CafeMap extends WorldMap {
  floor: Floor;
  kind: 'cafe' | 'lounge';
  furniture: Furniture[];
  rugs: { col: number; row: number; w: number; d: number; color: number; border: number }[];
  /** 큰 테이블 위 스탠드 */
  deskLamps: { col: number; row: number }[];
  /** 왼쪽 벽 창문 (y 범위, 타일 단위) */
  windows: [number, number][];
  barista: { col: number; row: number } | null;
  /** 앞쪽 칸막이에 난 계단 입구 (이 칸들에서 앞으로 걸어가면 다른 층) */
  stairsGate: { cols: [number, number]; to: Floor; up: boolean };
  /** 1층 문 (왼쪽 벽, y 범위 타일 단위). 나가면 로그아웃 */
  door: [number, number] | null;
}

export const ZONE_NAMES: Record<string, string> = {
  window: '창가 바',
  table: '큰 테이블',
  duo: '2인석',
  sofa: '소파',
  lwindow: '2층 창가',
  ldesk: '2층 긴 책상',
  lduo: '2층 2인석',
  lsofa: '2층 소파',
  lbean: '2층 빈백',
};

function grid<T>(rows: number, cols: number, v: T): T[][] {
  return Array.from({ length: rows }, () => Array<T>(cols).fill(v));
}

function builder(floor: Floor, cols: number, rows: number) {
  const blocked = grid(rows, cols, false);
  const furniture: Furniture[] = [];
  const seats: Seat[] = [];
  const block = (c: number, r: number, w = 1, d = 1) => {
    for (let y = r; y < r + d; y++) for (let x = c; x < c + w; x++) if (blocked[y]?.[x] !== undefined) blocked[y]![x] = true;
  };
  const place = (f: Furniture, solid = true) => {
    furniture.push(f);
    if (solid) block(f.col, f.row, f.w, f.d);
  };
  const seat = (zone: string, col: number, row: number, facing: Facing, rest?: Seat['rest']) => {
    seats.push({ id: `${floor}-${zone}-${seats.length}`, zone, col, row, facing, rest });
  };
  return { blocked, furniture, seats, block, place, seat, heights: grid(rows, cols, 0) };
}

/** 1층 카페 (18 × 14) */
export function buildCafe(): CafeMap {
  const cols = 18;
  const rows = 14;
  const b = builder(1, cols, rows);

  // 카운터 + 바리스타 (오른쪽 벽 앞)
  b.place({ kind: 'counter', col: 9, row: 1, w: 8, d: 1 });
  b.block(9, 0, 8, 1);
  // 낮은 진열장 (트로피·도자기·피규어)
  b.place({ kind: 'shelf', col: 2, row: 0, w: 5, d: 1 });

  // 창가 바 (왼쪽 벽 창문 앞)
  b.place({ kind: 'bar', col: 0, row: 2, w: 1, d: 9 });
  for (const r of [3, 5, 7, 9]) b.seat('window', 1, r, 'nc');

  // 큰 공용 테이블
  b.place({ kind: 'table', col: 6, row: 6, w: 6, d: 2 });
  for (let c = 6; c < 12; c++) {
    b.seat('table', c, 5, 'pr');
    b.seat('table', c, 8, 'nr');
  }

  // 2인석 (오른쪽 그룹 존). 문·계단 앞은 동선이라 비워 둔다
  for (const [c, r] of [[14, 5]] as const) {
    b.place({ kind: 'round', col: c, row: r, w: 1, d: 1 });
    b.seat('duo', c, r + 1, 'nr');
    b.seat('duo', c + 1, r, 'nc');
  }

  // 소파 코너
  // 소파는 카메라 쪽을 보게(앞모습이 보이게) 커피테이블 뒤에 둔다
  b.place({ kind: 'sofa', col: 13, row: 9, w: 3, d: 1, facing: 'pr' }, false);
  for (const c of [13, 14, 15]) b.seat('sofa', c, 9, 'pr');
  b.place({ kind: 'coffeeTable', col: 13, row: 10, w: 3, d: 1 });
  // 1인 소파는 커피테이블 건너편에서 소파를 마주 보게 (가구끼리 딱 붙지 않게)
  b.place({ kind: 'armchair', col: 14, row: 11, w: 1, d: 1, facing: 'nr' }, false);
  b.seat('sofa', 14, 11, 'nr');

  // 식물은 모서리에만: 창가 안쪽 구석, 진열장 옆, 카운터 끝, 소파 뒤 구석
  for (const [c, r] of [
    [1, 1],
    [7, 0],
    [17, 3],
    [17, 8],
  ] as const) b.place({ kind: 'plant', col: c, row: r, w: 1, d: 1 });
  b.place({ kind: 'floorLamp', col: 12, row: 9, w: 1, d: 1 }); // 소파 왼쪽 팔걸이 옆

  return {
    floor: 1,
    kind: 'cafe',
    cols,
    rows,
    blocked: b.blocked,
    heights: b.heights,
    seats: b.seats,
    furniture: b.furniture,
    rugs: [
      { col: 5, row: 4, w: 8, d: 6, color: 0xd6b08a, border: 0xa8744a },
      { col: 12, row: 9, w: 5, d: 4, color: 0xc9b49a, border: 0x8f7458 },
    ],
    deskLamps: [
      { col: 7, row: 6 },
      { col: 10, row: 7 },
    ],
    windows: [
      [2.3, 5.7],
      [6.3, 9.7],
    ],
    barista: { col: 12.5, row: 0.5 },
    stairsGate: { cols: [6, 7], to: 2, up: true },
    door: [11.75, 13.15],
    spawn: { col: 9, row: 11 },
  };
}

/** 2층 라운지 (16 × 12): 책장 벽, 창가, 긴 책상, 소파 */
export function buildLounge(): CafeMap {
  const cols = 16;
  const rows = 12;
  const b = builder(2, cols, rows);

  // 오른쪽 벽: 책장 - 그림 + 낮은 장(레코드 플레이어) - 책장
  b.place({ kind: 'bookcase', col: 2, row: 0, w: 3, d: 1 });
  b.place({ kind: 'credenza', col: 6, row: 0, w: 4, d: 1 });
  b.place({ kind: 'bookcase', col: 11, row: 0, w: 3, d: 1 });

  // 창가 바
  b.place({ kind: 'bar', col: 0, row: 2, w: 1, d: 7 });
  for (const r of [3, 5, 7]) b.seat('lwindow', 1, r, 'nc');

  // 긴 책상
  b.place({ kind: 'table', col: 5, row: 4, w: 5, d: 2 });
  for (let c = 5; c < 10; c++) {
    b.seat('ldesk', c, 3, 'pr');
    b.seat('ldesk', c, 6, 'nr');
  }

  // 2인석
  b.place({ kind: 'round', col: 12, row: 4, w: 1, d: 1 });
  b.seat('lduo', 12, 5, 'nr');
  b.seat('lduo', 13, 4, 'nc');

  // 긴 소파(데이베드): 누워서 잔다. 자리는 가운데 칸, 머리는 +col 쪽
  b.place({ kind: 'daybed', col: 10, row: 9, w: 3, d: 1 }, false);
  b.block(10, 9);
  b.block(12, 9);
  b.seat('lsofa', 11, 9, 'pc', 'lie');
  // 빈백: 푹 기대서 존다
  b.place({ kind: 'beanbag', col: 13, row: 7, w: 1, d: 1, facing: 'nc' }, false);
  b.seat('lbean', 13, 7, 'nc', 'lean');
  b.place({ kind: 'beanbag', col: 14, row: 9, w: 1, d: 1, facing: 'nr' }, false);
  b.seat('lbean', 14, 9, 'nr', 'lean');

  for (const [c, r] of [
    [1, 1],
    [15, 2],
  ] as const) b.place({ kind: 'plant', col: c, row: r, w: 1, d: 1 });
  b.place({ kind: 'floorLamp', col: 15, row: 10, w: 1, d: 1 });

  return {
    floor: 2,
    kind: 'lounge',
    cols,
    rows,
    blocked: b.blocked,
    heights: b.heights,
    seats: b.seats,
    furniture: b.furniture,
    rugs: [{ col: 9, row: 7, w: 7, d: 4, color: 0xc9b49a, border: 0x8f7458 }],
    deskLamps: [
      { col: 6, row: 4 },
      { col: 8, row: 5 },
      { col: 12, row: 4 },
    ],
    windows: [
      [2.3, 5.7],
      [6.3, 9.7],
    ],
    barista: null,
    stairsGate: { cols: [6, 7], to: 1, up: false },
    door: null,
    spawn: { col: 6.5, row: 10.5 },
  };
}

export function buildFloor(floor: Floor): CafeMap {
  return floor === 2 ? buildLounge() : buildCafe();
}
