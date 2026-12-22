/**
 * 서울 느낌 오픈월드 맵 데이터. 렌더링과 분리해서 순수 데이터로 만든다.
 * 좌표는 타일 (col, row). col+ 는 화면 오른쪽 아래, row+ 는 왼쪽 아래.
 */

export const MAP_COLS = 64;
export const MAP_ROWS = 50;

export enum T {
  Grass,
  Road,
  Sidewalk,
  Crosswalk,
  Water,
  Bridge,
  Sand,
  Plaza,
  Wood,
  Tile,
  Carpet,
  Hill,
  Path,
}

export type Facing = 'pc' | 'pr' | 'nc' | 'nr';

export interface Building {
  kind: 'building';
  col: number;
  row: number;
  w: number;
  d: number;
  height: number;
  color: number;
  roof: number;
  windows?: boolean;
  label?: string;
}

/** 안이 보이게 앞벽을 낮게 자른 건물 (학교, 도서관, 카페) */
export interface Room {
  kind: 'room';
  id: string;
  name: string;
  col: number;
  row: number;
  w: number;
  d: number;
  wall: number;
  floor: T;
  /** 앞벽(row 최대쪽) 출입문 col 범위 */
  door: [number, number];
}

export interface Prop {
  kind: 'tree' | 'pine' | 'bench' | 'lamp' | 'car' | 'tower' | 'hill' | 'flower' | 'umbrella' | 'shelf' | 'counter' | 'board' | 'sign';
  col: number;
  row: number;
  color?: number;
  /** 크기 등 추가 값 */
  size?: number;
  facing?: Facing;
  text?: string;
}

/** 공부 자리: 의자 위치 + 바라보는 방향, 책상은 바라보는 쪽 한 칸 */
export interface Seat {
  id: string;
  zone: string;
  col: number;
  row: number;
  facing: Facing;
}

export interface Desk {
  col: number;
  row: number;
  style: 'school' | 'library' | 'cafe' | 'picnic';
}

export interface Label {
  col: number;
  row: number;
  text: string;
  z: number;
}

export interface WorldMap {
  tiles: T[][];
  blocked: boolean[][];
  buildings: Building[];
  rooms: Room[];
  props: Prop[];
  seats: Seat[];
  desks: Desk[];
  labels: Label[];
  spawn: { col: number; row: number };
}

const FACING_DELTA: Record<Facing, [number, number]> = { pc: [1, 0], pr: [0, 1], nc: [-1, 0], nr: [0, -1] };

export function buildSeoul(): WorldMap {
  const tiles: T[][] = Array.from({ length: MAP_ROWS }, () => Array<T>(MAP_COLS).fill(T.Grass));
  const blocked: boolean[][] = Array.from({ length: MAP_ROWS }, () => Array<boolean>(MAP_COLS).fill(false));
  const buildings: Building[] = [];
  const rooms: Room[] = [];
  const props: Prop[] = [];
  const seats: Seat[] = [];
  const desks: Desk[] = [];
  const labels: Label[] = [];

  const fill = (c0: number, r0: number, w: number, d: number, t: T) => {
    for (let r = r0; r < r0 + d; r++) for (let c = c0; c < c0 + w; c++) if (tiles[r]?.[c] !== undefined) tiles[r]![c] = t;
  };
  const block = (c0: number, r0: number, w: number, d: number, v = true) => {
    for (let r = r0; r < r0 + d; r++) for (let c = c0; c < c0 + w; c++) if (blocked[r]?.[c] !== undefined) blocked[r]![c] = v;
  };
  const prop = (p: Prop, solid = true) => {
    props.push(p);
    if (solid) block(p.col, p.row, 1, 1);
  };
  const building = (b: Omit<Building, 'kind'>) => {
    buildings.push({ kind: 'building', ...b });
    block(b.col, b.row, b.w, b.d);
    if (b.label) labels.push({ col: b.col + b.w / 2, row: b.row + b.d / 2, text: b.label, z: b.height + 18 });
  };
  /** 책상 + 의자. 의자는 책상의 반대편 한 칸. */
  const seat = (zone: string, deskCol: number, deskRow: number, facing: Facing, style: Desk['style']) => {
    const [dc, dr] = FACING_DELTA[facing];
    desks.push({ col: deskCol, row: deskRow, style });
    block(deskCol, deskRow, 1, 1);
    seats.push({ id: `${zone}-${seats.length}`, zone, col: deskCol - dc, row: deskRow - dr, facing });
  };
  const room = (r: Omit<Room, 'kind'>) => {
    rooms.push({ kind: 'room', ...r });
    fill(r.col, r.row, r.w, r.d, r.floor);
    // 벽 둘레는 막고, 앞벽 출입문만 연다
    block(r.col, r.row, r.w, 1);
    block(r.col, r.row, 1, r.d);
    block(r.col + r.w - 1, r.row, 1, r.d);
    block(r.col, r.row + r.d - 1, r.w, 1);
    block(r.door[0], r.row + r.d - 1, r.door[1] - r.door[0] + 1, 1, false);
    labels.push({ col: r.col + r.w / 2, row: r.row + r.d / 2, text: r.name, z: 92 });
  };

  // ── 도로망 ─────────────────────────────────────────────
  fill(0, 14, MAP_COLS, 2, T.Road); // 테헤란로 느낌 동서 대로
  fill(0, 13, MAP_COLS, 1, T.Sidewalk);
  fill(0, 16, MAP_COLS, 1, T.Sidewalk);
  fill(28, 0, 2, 32, T.Road); // 남북 대로
  fill(27, 0, 1, 32, T.Sidewalk);
  fill(30, 0, 1, 32, T.Sidewalk);
  fill(27, 13, 4, 4, T.Road);
  fill(26, 14, 1, 2, T.Crosswalk);
  fill(31, 14, 1, 2, T.Crosswalk);
  fill(28, 12, 2, 1, T.Crosswalk);
  fill(28, 17, 2, 1, T.Crosswalk);
  fill(0, 30, MAP_COLS, 2, T.Sidewalk); // 강변 산책로

  // ── 한강 + 다리 ────────────────────────────────────────
  fill(0, 32, MAP_COLS, 7, T.Water);
  block(0, 32, MAP_COLS, 7);
  fill(27, 32, 4, 7, T.Bridge);
  block(27, 32, 4, 7, false);
  block(27, 32, 1, 7);
  block(30, 32, 1, 7);
  fill(0, 39, MAP_COLS, 1, T.Sand);

  // ── 학교 (북서) ────────────────────────────────────────
  fill(2, 1, 20, 12, T.Plaza);
  room({ id: 'school', name: '🏫 학교 교실', col: 3, row: 2, w: 15, d: 10, wall: 0xf1e4c8, floor: T.Wood, door: [9, 11] });
  prop({ kind: 'board', col: 10, row: 3, color: 0x2f5d4a }, true);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) seat('school', 5 + c * 3, 5 + r * 2, 'nr', 'school');
  building({ col: 19, row: 2, w: 3, d: 5, height: 70, color: 0xd9a066, roof: 0x8f5a3a, label: '🏪 편의점' });

  // ── 도서관 (북동) ──────────────────────────────────────
  room({ id: 'library', name: '📚 도서관', col: 33, row: 2, w: 14, d: 10, wall: 0xd8d4e8, floor: T.Carpet, door: [39, 41] });
  for (let c = 35; c < 45; c += 1) if (c !== 40) prop({ kind: 'shelf', col: c, row: 3, color: 0x7a4e32 });
  for (const tc of [36, 43]) for (const tr of [6, 8]) {
    seat('library', tc, tr, 'pc', 'library');
    seat('library', tc + 1, tr, 'nc', 'library');
  }

  // ── 남산 + 타워 (북동 끝) ──────────────────────────────
  fill(50, 0, 14, 13, T.Hill);
  prop({ kind: 'hill', col: 51, row: 2, size: 10 }, false);
  block(52, 3, 8, 8);
  prop({ kind: 'tower', col: 56, row: 6 }, false);
  labels.push({ col: 56.5, row: 6.5, text: '🗼 남산타워', z: 250 });
  for (const [c, r] of [[50, 1], [51, 11], [61, 2], [62, 9], [50, 7], [60, 12], [63, 5]] as const) prop({ kind: 'pine', col: c, row: r });

  // ── 공원 (남서) ────────────────────────────────────────
  fill(2, 18, 18, 11, T.Grass);
  fill(2, 23, 18, 1, T.Path);
  fill(10, 18, 1, 11, T.Path);
  for (const [c, r] of [[3, 19], [6, 20], [4, 26], [8, 27], [13, 19], [17, 21], [15, 26], [18, 27], [3, 22]] as const) prop({ kind: 'tree', col: c, row: r });
  for (const [c, r] of [[7, 22], [12, 22], [14, 24], [6, 25]] as const) prop({ kind: 'flower', col: c, row: r }, false);
  seat('park', 12, 20, 'pc', 'picnic');
  seat('park', 16, 24, 'nr', 'picnic');
  seat('park', 5, 24, 'pr', 'picnic');
  labels.push({ col: 10.5, row: 23.5, text: '🌳 공원', z: 60 });

  // ── 아파트 / 빌딩 ──────────────────────────────────────
  building({ col: 21, row: 18, w: 4, d: 4, height: 190, color: 0xe9e3d6, roof: 0xb8463c, windows: true });
  building({ col: 21, row: 24, w: 4, d: 4, height: 160, color: 0xdcd6ea, roof: 0x4a6fa8, windows: true, label: '🏢 아파트' });
  building({ col: 45, row: 18, w: 5, d: 5, height: 300, color: 0x9fb8d0, roof: 0x5b6f86, windows: true, label: '🏙️ 타워' });
  building({ col: 52, row: 18, w: 4, d: 3, height: 90, color: 0xe8b86a, roof: 0x9a5a34, windows: true });
  building({ col: 57, row: 18, w: 5, d: 4, height: 120, color: 0xc9d9b8, roof: 0x5e7d4a, windows: true });
  building({ col: 52, row: 24, w: 5, d: 4, height: 70, color: 0xf0d2d2, roof: 0xb85a6a, windows: true, label: '🛍️ 상가' });

  // ── 카페 (중앙 동쪽) ───────────────────────────────────
  fill(32, 18, 11, 10, T.Plaza);
  room({ id: 'cafe', name: '☕ 카페', col: 33, row: 18, w: 9, d: 8, wall: 0xc98b5a, floor: T.Tile, door: [36, 38] });
  prop({ kind: 'counter', col: 35, row: 19, color: 0x6b4a33 });
  prop({ kind: 'counter', col: 36, row: 19, color: 0x6b4a33 });
  prop({ kind: 'counter', col: 37, row: 19, color: 0x6b4a33 });
  seat('cafe', 35, 22, 'pc', 'cafe');
  seat('cafe', 39, 22, 'nc', 'cafe');
  seat('cafe', 35, 23, 'nr', 'cafe');
  seat('cafe', 39, 23, 'nr', 'cafe');
  for (const c of [33, 42]) prop({ kind: 'umbrella', col: c, row: 27, color: 0xe05a4a });

  // ── 가로수, 가로등, 차 ────────────────────────────────
  for (let c = 1; c < MAP_COLS; c += 4) {
    if (c >= 26 && c <= 31) continue;
    const nearDoor = (c >= 8 && c <= 12) || (c >= 38 && c <= 42);
    if (!nearDoor) prop({ kind: c % 8 === 1 ? 'lamp' : 'tree', col: c, row: 12, size: 0.7 });
    prop({ kind: c % 8 === 1 ? 'tree' : 'lamp', col: c, row: 17, size: 0.7 });
  }
  for (let r = 19; r < 30; r += 4) {
    prop({ kind: 'lamp', col: 26, row: r });
    prop({ kind: 'tree', col: 31, row: r, size: 0.7 });
  }
  prop({ kind: 'car', col: 8, row: 14, color: 0xe05a4a, facing: 'pc' });
  prop({ kind: 'car', col: 20, row: 15, color: 0x4fa3e0, facing: 'nc' });
  prop({ kind: 'car', col: 44, row: 14, color: 0xf0c83a, facing: 'pc' });
  prop({ kind: 'car', col: 28, row: 22, color: 0xf4f4f0, facing: 'pr' });
  prop({ kind: 'car', col: 29, row: 6, color: 0x2f2f38, facing: 'nr' });

  // ── 강 건너 한강공원 (남쪽) ────────────────────────────
  fill(0, 40, MAP_COLS, 10, T.Grass);
  fill(0, 42, MAP_COLS, 1, T.Path);
  fill(28, 39, 2, 11, T.Path);
  for (let c = 2; c < MAP_COLS; c += 5) if (c < 26 || c > 32) prop({ kind: 'tree', col: c, row: 46 + (c % 3) });
  for (const c of [8, 14, 20, 38, 46]) prop({ kind: 'umbrella', col: c, row: 44, color: [0xf0c83a, 0x4fa3e0, 0xe05a4a, 0x46b07a, 0xd977b0][c % 5] });
  seat('hangang', 10, 44, 'pc', 'picnic');
  seat('hangang', 16, 44, 'nc', 'picnic');
  seat('hangang', 40, 44, 'pc', 'picnic');
  seat('hangang', 48, 44, 'nc', 'picnic');
  labels.push({ col: 32, row: 35.5, text: '🌊 한강', z: 10 });
  labels.push({ col: 30, row: 43, text: '⛺ 한강공원', z: 50 });

  // 맵 가장자리
  block(0, 0, MAP_COLS, 1);
  block(0, 0, 1, MAP_ROWS);
  block(MAP_COLS - 1, 0, 1, MAP_ROWS);
  block(0, MAP_ROWS - 1, MAP_COLS, 1);

  return { tiles, blocked, buildings, rooms, props, seats, desks, labels, spawn: { col: 30, row: 18 } };
}

export const ZONE_NAMES: Record<string, string> = {
  school: '학교 교실',
  library: '도서관',
  cafe: '카페',
  park: '공원',
  hangang: '한강공원',
};
