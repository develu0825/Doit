import Phaser from 'phaser';
import { UNIT, depthOf, fillPolys, project, shade, boxPolys, type BoxFaces, type Poly } from '../iso';
import { MAP_COLS, MAP_ROWS, T, type Building, type Desk, type Prop, type Room, type Seat, type WorldMap } from './map';
import { TILE_COLOR } from './palette';

const U = UNIT;

/** 타일 좌표 기준 상자 (단위: 타일 → 월드 유닛 변환은 내부에서) */
function box(polys: Poly[], x: number, y: number, z: number, w: number, d: number, h: number, color: number, faces?: BoxFaces) {
  polys.push(...boxPolys(x, y, z, w, d, h, color, faces));
}

/** 그래픽 하나를 타일 위치에 두고 깊이를 정한다. 폴리곤은 월드 절대 좌표. */
function place(scene: Phaser.Scene, polys: Poly[], depthCol: number, depthRow: number, bias = 0) {
  const g = scene.add.graphics();
  fillPolys(g, polys);
  g.setDepth(depthOf(depthCol, depthRow) + bias);
  return g;
}

function hash(c: number, r: number) {
  let h = (c * 374761393 + r * 668265263) ^ 0x5bd1e995;
  h = (h ^ (h >>> 13)) * 1274126177;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

// ── 바닥 ───────────────────────────────────────────────────
function renderGround(scene: Phaser.Scene, map: WorldMap) {
  const g = scene.add.graphics().setDepth(-1e7);
  const tile = (c: number, r: number, color: number, x0 = 0, y0 = 0, x1 = 1, y1 = 1) => {
    const P = (x: number, y: number) => project((c + x) * U, (r + y) * U);
    g.fillStyle(color).fillPoints([P(x0, y0), P(x1, y0), P(x1, y1), P(x0, y1)], true);
  };
  for (let r = 0; r < MAP_ROWS; r++) {
    for (let c = 0; c < MAP_COLS; c++) {
      const t = map.tiles[r]![c]!;
      const n = hash(c, r);
      let color = TILE_COLOR[t];
      if (t === T.Grass || t === T.Hill) color = shade(color, (n - 0.5) * 0.12);
      else if (t === T.Wood || t === T.Tile || t === T.Plaza) color = shade(color, (c + r) % 2 ? -0.05 : 0.02);
      else if (t === T.Water) color = shade(color, (n - 0.5) * 0.08);
      tile(c, r, color);

      if (t === T.Crosswalk) {
        const along = c === 26 || c === 31; // 동서 대로를 건너는 횡단보도
        for (let i = 0; i < 4; i++) {
          if (along) tile(c, r, 0xf4f4f0, 0.15, i * 0.25 + 0.05, 0.85, i * 0.25 + 0.17);
          else tile(c, r, 0xf4f4f0, i * 0.25 + 0.05, 0.15, i * 0.25 + 0.17, 0.85);
        }
      }
      if (t === T.Road && r === 14 && c % 3 === 0 && (c < 27 || c > 30)) tile(c, r, 0xf0c83a, 0.1, 0.94, 0.7, 1.06);
      if (t === T.Road && c === 28 && r % 3 === 0 && (r < 13 || r > 16)) tile(c, r, 0xf0c83a, 0.94, 0.1, 1.06, 0.7);
      if (t === T.Sidewalk && (c + r) % 2 === 0) tile(c, r, shade(color, -0.06), 0.05, 0.05, 0.95, 0.95);
      if (t === T.Grass && n > 0.93) tile(c, r, shade(color, -0.2), 0.4, 0.4, 0.55, 0.55);
    }
  }
  // 강 둑 (물 쪽으로 떨어지는 면)
  const bank: Poly[] = [];
  for (let c = 0; c < MAP_COLS; c++) {
    if (c >= 27 && c <= 30) continue;
    box(bank, c * U, 32 * U - 2, -10, U, 2, 10, 0x9a8f7a, { top: false, right: false });
  }
  fillPolys(g, bank);

  // 물결 반짝임
  const shimmer = scene.add.graphics().setDepth(-1e7 + 1);
  for (let i = 0; i < 70; i++) {
    const c = Math.floor(hash(i, 7) * MAP_COLS);
    const r = 32 + Math.floor(hash(i, 13) * 7);
    if (map.tiles[r]![c] !== T.Water) continue;
    const a = project((c + 0.2) * U, (r + 0.5) * U);
    shimmer.fillStyle(0xd8f0ff, 0.7).fillRect(a.x, a.y, 10 + hash(i, 3) * 10, 2);
  }
  scene.tweens.add({ targets: shimmer, alpha: 0.2, duration: 1400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
}

// ── 다리 난간 ──────────────────────────────────────────────
function renderBridge(scene: Phaser.Scene) {
  for (let r = 32; r < 39; r++) {
    for (const c of [27, 30]) {
      const p: Poly[] = [];
      box(p, c * U + (c === 27 ? 2 : 22), r * U, 0, 8, U, 10, 0xd0ccc4);
      if (r % 2 === 0) box(p, c * U + (c === 27 ? 2 : 22), r * U + 12, 10, 8, 8, 10, 0xb8463c);
      place(scene, p, c + 0.5, r + 0.5);
    }
  }
}

// ── 건물: 1타일 기둥으로 잘라서 정확히 정렬 ────────────────
function renderBuilding(scene: Phaser.Scene, b: Building) {
  for (let r = b.row; r < b.row + b.d; r++) {
    for (let c = b.col; c < b.col + b.w; c++) {
      const lastRow = r === b.row + b.d - 1;
      const lastCol = c === b.col + b.w - 1;
      const p: Poly[] = [];
      box(p, c * U, r * U, 0, U, U, b.height, b.color, { top: false, left: lastRow, right: lastCol });
      box(p, c * U, r * U, b.height, U, U, 4, b.roof, { left: lastRow, right: lastCol });
      if (b.windows) {
        for (let z = 18; z < b.height - 14; z += 26) {
          if (lastRow) box(p, c * U + 8, (r + 1) * U, z, 16, 0.5, 12, 0x6fa8d8, { top: false, right: false });
          if (lastCol) box(p, (c + 1) * U, r * U + 8, z, 0.5, 16, 12, 0x5f98c8, { top: false, left: false });
        }
      } else if (lastRow) {
        box(p, c * U + 6, (r + 1) * U, 0, 20, 0.5, 30, 0xf4f0e6, { top: false, right: false });
      }
      place(scene, p, c + 0.5, r + 0.5);
    }
  }
}

// ── 안이 보이는 방 ─────────────────────────────────────────
function renderRoom(scene: Phaser.Scene, room: Room) {
  const backH = 64;
  const lowH = 12;
  const lastRow = room.row + room.d - 1;
  const lastCol = room.col + room.w - 1;
  for (let r = room.row; r < room.row + room.d; r++) {
    for (let c = room.col; c < room.col + room.w; c++) {
      const back = r === room.row || c === room.col;
      const front = r === lastRow || c === lastCol;
      if (!back && !front) continue;
      if (r === lastRow && c >= room.door[0] && c <= room.door[1]) continue;
      const h = back ? backH : lowH;
      const p: Poly[] = [];
      box(p, c * U, r * U, 0, U, U, h, room.wall, {});
      // 창문 (뒷벽 안쪽 면)
      if (r === room.row && c !== room.col && c % 2 === 0) box(p, c * U + 6, (r + 1) * U, 26, 20, 0.5, 22, 0xa8d8f0, { top: false, right: false });
      if (c === room.col && r !== room.row && r % 2 === 0) box(p, (c + 1) * U, r * U + 6, 26, 0.5, 20, 22, 0x98c8e0, { top: false, left: false });
      place(scene, p, c + 0.5, r + 0.5);
    }
  }
  // 문틀 기둥
  for (const c of [room.door[0] - 1, room.door[1] + 1]) {
    const p: Poly[] = [];
    box(p, c * U + 10, lastRow * U, 0, 12, U, 40, shade(room.wall, -0.15));
    place(scene, p, c + 0.5, lastRow + 0.5, 1);
  }
}

// ── 책상, 의자 ─────────────────────────────────────────────
const DESK_STYLE: Record<Desk['style'], { color: number; h: number; inset: number }> = {
  school: { color: 0xd9b27a, h: 18, inset: 4 },
  library: { color: 0x6b4a33, h: 16, inset: 0 },
  cafe: { color: 0xf4f0e6, h: 18, inset: 6 },
  picnic: { color: 0xb07a48, h: 14, inset: 1 },
};

function renderDesk(scene: Phaser.Scene, d: Desk) {
  const s = DESK_STYLE[d.style];
  const p: Poly[] = [];
  const x = d.col * U + s.inset;
  const y = d.row * U + s.inset;
  const w = U - s.inset * 2;
  for (const [lx, ly] of [[0, 0], [w - 3, 0], [0, w - 3], [w - 3, w - 3]] as const) box(p, x + lx, y + ly, 0, 3, 3, s.h - 3, shade(s.color, -0.3));
  box(p, x, y, s.h - 3, w, w, 3, s.color);
  if (d.style === 'library') box(p, x + 18, y + 4, s.h, 4, 4, 10, 0xf0c83a); // 스탠드
  if (d.style === 'school' || d.style === 'library') box(p, x + 6, y + 8, s.h, 10, 8, 2, 0xf4f4f0); // 책
  place(scene, p, d.col + 0.5, d.row + 0.5);
}

function renderChair(scene: Phaser.Scene, seat: Seat) {
  const p: Poly[] = [];
  const x = seat.col * U + 9;
  const y = seat.row * U + 9;
  const color = 0x8a5a3a;
  box(p, x, y, 0, 14, 14, 10, shade(color, -0.2));
  box(p, x, y, 10, 14, 14, 2, color);
  place(scene, p, seat.col + 0.5, seat.row + 0.5, -5);
}

// ── 소품 ───────────────────────────────────────────────────
function renderProp(scene: Phaser.Scene, pr: Prop) {
  const p: Poly[] = [];
  const cx = pr.col * U + U / 2;
  const cy = pr.row * U + U / 2;
  const k = pr.size ?? 1;
  switch (pr.kind) {
    case 'tree': {
      const leaf = [0x5bb04f, 0x4fa04a, 0x6cc05a][pr.col % 3]!;
      box(p, cx - 4, cy - 4, 0, 8, 8, 18 * k, 0x7a4e32);
      box(p, cx - 13 * k, cy - 13 * k, 16 * k, 26 * k, 26 * k, 20 * k, leaf);
      box(p, cx - 8 * k, cy - 8 * k, 36 * k, 16 * k, 16 * k, 12 * k, shade(leaf, 0.08));
      break;
    }
    case 'pine': {
      box(p, cx - 3, cy - 3, 0, 6, 6, 12, 0x6b4430);
      [24, 18, 11].forEach((s, i) => box(p, cx - s / 2, cy - s / 2, 10 + i * 14, s, s, 15, 0x2f7a4a));
      break;
    }
    case 'lamp': {
      box(p, cx - 2, cy - 2, 0, 4, 4, 52, 0x3a3d48);
      box(p, cx - 5, cy - 5, 52, 10, 10, 5, 0xfff2b0);
      break;
    }
    case 'flower': {
      const cols = [0xf05a7a, 0xf0c83a, 0xf4f4f0, 0xb07af0];
      for (let i = 0; i < 5; i++) box(p, cx - 12 + hash(pr.col, i) * 20, cy - 12 + hash(i, pr.row) * 20, 0, 4, 4, 4, cols[i % 4]!);
      break;
    }
    case 'car': {
      const along = pr.facing === 'pc' || pr.facing === 'nc';
      const [L, Wd] = [28, 16];
      const [w, d] = along ? [L, Wd] : [Wd, L];
      const x = cx - w / 2;
      const y = cy - d / 2;
      for (const [wx, wy] of along ? [[3, -1], [L - 9, -1], [3, Wd - 2], [L - 9, Wd - 2]] : [[-1, 3], [-1, L - 9], [Wd - 2, 3], [Wd - 2, L - 9]])
        box(p, x + wx!, y + wy!, 0, along ? 6 : 3, along ? 3 : 6, 6, 0x1e1e24);
      box(p, x, y, 3, w, d, 9, pr.color ?? 0xe05a4a);
      const [cw, cd] = along ? [16, Wd - 2] : [Wd - 2, 16];
      box(p, cx - cw / 2, cy - cd / 2, 12, cw, cd, 7, 0x2a3a58);
      box(p, cx - cw / 2, cy - cd / 2, 19, cw, cd, 1.5, pr.color ?? 0xe05a4a);
      break;
    }
    case 'umbrella': {
      box(p, cx - 1.5, cy - 1.5, 0, 3, 3, 40, 0xe8e2d4);
      box(p, cx - 20, cy - 20, 40, 40, 40, 4, pr.color ?? 0xe05a4a);
      box(p, cx - 12, cy - 12, 44, 24, 24, 3, shade(pr.color ?? 0xe05a4a, 0.25));
      break;
    }
    case 'shelf': {
      const x = pr.col * U + 2;
      const y = pr.row * U + 4;
      box(p, x, y, 0, U - 4, 16, 52, pr.color ?? 0x7a4e32);
      const books = [0xc8473c, 0x4fa3e0, 0xf0c83a, 0x46b07a, 0x8a6ff0];
      for (let shelf = 0; shelf < 4; shelf++)
        for (let i = 0; i < 4; i++) box(p, x + 2 + i * 7, y + 16, 4 + shelf * 12, 5, 0.5, 9, books[(i + shelf + pr.col) % 5]!, { top: false, right: false });
      break;
    }
    case 'counter': {
      box(p, pr.col * U, pr.row * U + 4, 0, U, 24, 22, pr.color ?? 0x6b4a33);
      box(p, pr.col * U, pr.row * U + 4, 22, U, 24, 2, 0xf4f0e6);
      if (pr.col % 2) box(p, pr.col * U + 10, pr.row * U + 10, 24, 8, 8, 10, 0x3a3d48); // 커피머신
      break;
    }
    case 'board': {
      box(p, (pr.col - 2) * U, pr.row * U - 4, 18, U * 5, 3, 34, 0x8a6a48);
      box(p, (pr.col - 2) * U + 3, pr.row * U - 1, 21, U * 5 - 6, 0.5, 28, pr.color ?? 0x2f5d4a, { top: false, right: false });
      break;
    }
    case 'hill': {
      const s = pr.size ?? 10;
      [0, 1, 2, 3].forEach((i) => {
        const inset = i * 1.2 + 0.5;
        box(p, (pr.col + inset) * U, (pr.row + inset) * U, i * 22, (s - inset * 2) * U, (s - inset * 2) * U, 22, shade(0x5fa556, i * 0.05 - 0.05));
      });
      break;
    }
    case 'tower': {
      const z0 = 88;
      box(p, cx - 6, cy - 6, z0, 12, 12, 130, 0xe8e2d4);
      box(p, cx - 14, cy - 14, z0 + 110, 28, 28, 16, 0xd8d4e8);
      box(p, cx - 11, cy - 11, z0 + 126, 22, 22, 8, 0x8ab0d8);
      box(p, cx - 2, cy - 2, z0 + 134, 4, 4, 50, 0xc8473c);
      break;
    }
    default:
      return;
  }
  // 언덕과 타워는 큰 덩어리라 언덕 중심 깊이를 쓴다
  if (pr.kind === 'tower') place(scene, p, pr.col + 0.5, pr.row + 0.5, 50);
  else if (pr.kind === 'hill') place(scene, p, pr.col + (pr.size ?? 10) / 2, pr.row + (pr.size ?? 10) / 2);
  else if (pr.kind === 'flower') place(scene, p, pr.col + 0.5, pr.row + 0.5, -20);
  else if (pr.kind === 'board') place(scene, p, pr.col, pr.row, -10);
  else place(scene, p, pr.col + 0.5, pr.row + 0.5);
}

// ── 이름표 ─────────────────────────────────────────────────
function renderLabels(scene: Phaser.Scene, map: WorldMap) {
  for (const l of map.labels) {
    const pos = project(l.col * U, l.row * U, l.z);
    scene.add
      .text(pos.x, pos.y, l.text, {
        fontFamily: 'Galmuri11, sans-serif',
        fontSize: '13px',
        color: '#fff7e0',
        stroke: '#2a1f12',
        strokeThickness: 4,
        resolution: 2,
      })
      .setOrigin(0.5)
      .setDepth(1e7);
  }
}

export function renderWorld(scene: Phaser.Scene, map: WorldMap) {
  renderGround(scene, map);
  renderBridge(scene);
  map.buildings.forEach((b) => renderBuilding(scene, b));
  map.rooms.forEach((r) => renderRoom(scene, r));
  map.desks.forEach((d) => renderDesk(scene, d));
  map.seats.forEach((s) => renderChair(scene, s));
  map.props.forEach((p) => renderProp(scene, p));
  renderLabels(scene, map);
}
