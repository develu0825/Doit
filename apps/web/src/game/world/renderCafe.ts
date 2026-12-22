import Phaser from 'phaser';
import { UNIT, depthOf, fillPolys, project, shade, boxPolys, softShadow, type BoxFaces, type Poly, type Pt } from '../iso';
import type { CafeMap, Furniture } from './cafe';
import type { Facing, Seat } from './types';

const U = UNIT;
const WALL_H = 150;
/** 화면을 꽉 채우려고 벽·바닥을 방 밖으로 늘린 길이 */
const EXT = 16 * 32;
const WALL_FULL = 900;
const WALL_T = 10;


const C = {
  floor: 0xb98a5e,
  slabL: 0x6f4a33,
  slabR: 0x573a28,
  wallL: 0xeedcc0,
  wallR: 0xbf6446,
  wallCap: 0x5a3b2c,
  wallEndL: 0x7a5038,
  wallEndR: 0x62402e,
  baseboard: 0x8a5d40,
  wood: 0x9a6640,
  woodDark: 0x6e4a30,
  woodLight: 0xc4925f,
  marble: 0xece4d8,
  cream: 0xf1e6d2,
  green: 0x5c9a5a,
  greenDark: 0x3f7a48,
  metal: 0xb9b8bf,
  dark: 0x2c2530,
  neon: 0xffa25c,
  screen: 0xcfe6ff,
};

const P = (x: number, y: number, z = 0): Pt => [x - y, (x + y) / 2 - z];
const box = (out: Poly[], x: number, y: number, z: number, w: number, d: number, h: number, color: number, faces?: BoxFaces) =>
  out.push(...boxPolys(x, y, z, w, d, h, color, faces));
/** 왼쪽 뒷벽(x = xo 평면) 위 사각형 */
const onWallL = (y0: number, y1: number, z0: number, z1: number, color: number, xo = 0.3): Poly => ({
  color,
  pts: [P(xo, y0, z0), P(xo, y1, z0), P(xo, y1, z1), P(xo, y0, z1)],
});
/** 오른쪽 뒷벽(y = yo 평면) 위 사각형 */
const onWallR = (x0: number, x1: number, z0: number, z1: number, color: number, yo = 0.3): Poly => ({
  color,
  pts: [P(x0, yo, z0), P(x1, yo, z0), P(x1, yo, z1), P(x0, yo, z1)],
});

/** 바닥 그림자 레이어 (바닥 위, 가구 아래) */
let shadowLayer: Phaser.GameObjects.Graphics | null = null;
function shadow(x: number, y: number, w: number, d: number, strength = 0.26, spread = 7) {
  if (shadowLayer) fillPolys(shadowLayer, softShadow(x, y, w, d, strength, spread));
}

function add(scene: Phaser.Scene, polys: Poly[], depth: number) {
  const g = scene.add.graphics();
  fillPolys(g, polys);
  g.setDepth(depth);
  return g;
}

function hash(a: number, b: number) {
  let h = (a * 374761393 + b * 668265263) ^ 0x5bd1e995;
  h = (h ^ (h >>> 13)) * 1274126177;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

// ── 방 껍데기: 바닥 판, 마루, 벽, 창문 ───────────────────────
function renderShell(scene: Phaser.Scene, map: CafeMap, glow: Phaser.GameObjects.Graphics) {
  const W = map.cols * U;
  const D = map.rows * U;
  const p: Poly[] = [];

  // 마루: 가로로 긴 널빤지. 방 밖(칸막이 너머)까지 깔아서 화면을 채우고, 바깥은 조금 어둡게
  const FW = W + EXT;
  const FD = D + EXT;
  const rowsAll = Math.ceil(FD / U);
  const colsAll = Math.ceil(FW / U);
  for (let r = 0; r < rowsAll; r++) {
    for (let c = 0; c <= colsAll; c += 2) {
      const off = r % 2;
      const x0 = Math.max(0, (c - off) * U);
      const x1 = Math.min(FW, (c - off + 2) * U);
      const outside = r >= map.rows || c - off >= map.cols;
      const dist = Math.max(0, r - map.rows + 1, c - off - map.cols + 1);
      for (let half = 0; half < 2; half++) {
        const y0 = r * U + half * (U / 2);
        if (x1 <= x0) continue;
        const color = shade(C.floor, (hash(c + half * 31, r) - 0.5) * 0.08 - (outside ? 0.16 + Math.min(dist, 8) * 0.05 : 0));
        p.push({ color, pts: [P(x0, y0), P(x1, y0), P(x1, y0 + U / 2), P(x0, y0 + U / 2)] });
        p.push({ color: shade(C.floor, -0.16), pts: [P(x0, y0 + U / 2 - 0.6), P(x1, y0 + U / 2 - 0.6), P(x1, y0 + U / 2), P(x0, y0 + U / 2)] });
      }
    }
  }

  // 벽 안쪽 면: 화면 위와 양옆 끝까지. 바닥 쪽은 살짝, 천장 쪽은 많이 어둡게
  const wallQuads = (col: number, plane: 'L' | 'R') => {
    const len = plane === 'L' ? FD : FW;
    const q = (z0: number, z1: number, c0: number, c1: number): Poly => {
      const pts = plane === 'L' ? [P(0, 0, z0), P(0, len, z0), P(0, len, z1), P(0, 0, z1)] : [P(0, 0, z0), P(len, 0, z0), P(len, 0, z1), P(0, 0, z1)];
      return { color: c0, pts, colors: [c0, c0, c1, c1] };
    };
    p.push(q(0, 24, shade(col, -0.16), col));
    p.push(q(24, WALL_H + 20, col, shade(col, -0.04)));
    p.push(q(WALL_H + 20, 420, shade(col, -0.04), shade(col, -0.42)));
    p.push(q(420, WALL_FULL, shade(col, -0.42), shade(col, -0.6)));
  };
  wallQuads(C.wallL, 'L');
  wallQuads(C.wallR, 'R');
  // 몰딩 (벽 중간 가로선)
  p.push(onWallL(0, FD, WALL_H + 8, WALL_H + 14, shade(C.wallL, -0.18)));
  p.push(onWallR(0, FW, WALL_H + 8, WALL_H + 14, shade(C.wallR, -0.18)));
  p.push(onWallL(0, FD, 0, 7, C.baseboard));
  p.push(onWallR(0, FW, 0, 7, shade(C.baseboard, -0.15)));
  // 벽 모서리 그늘 (두 벽이 만나는 곳)
  {
    const k = shade(C.wallL, -0.2);
    p.push({ color: k, pts: [P(0.3, 0, 0), P(0.3, 14, 0), P(0.3, 14, WALL_FULL), P(0.3, 0, WALL_FULL)], colors: [k, C.wallL, C.wallL, k], alpha: [0.9, 0, 0, 0.9] });
  }
  // 벽과 바닥이 만나는 곳 그늘 (AO)
  {
    const K = 0x000000;
    p.push({ color: K, pts: [P(0, 0), P(0, FD), P(18, FD), P(18, 0)], colors: [K, K, K, K], alpha: [0.28, 0.28, 0, 0] });
    p.push({ color: K, pts: [P(0, 0), P(FW, 0), P(FW, 18), P(0, 18)], colors: [K, K, K, K], alpha: [0.28, 0.28, 0, 0] });
  }

  // 창문: 노을 진 바깥 + 밤 도시
  const windows = [
    [2.3, 5.7],
    [6.3, 9.7],
  ];
  const bands = [0xffb46e, 0xf58d5c, 0xd56a68, 0x9a5078, 0x5e3a78, 0x3a2862];
  for (const [a, b] of windows) {
    const y0 = a! * U;
    const y1 = b! * U;
    const z0 = 46;
    const z1 = 176;
    p.push(onWallL(y0 - 5, y1 + 5, z0 - 6, z1 + 5, C.woodDark));
    const bh = (z1 - z0) / bands.length;
    bands.forEach((col, i) => p.push(onWallL(y0, y1, z0 + i * bh, z0 + (i + 1) * bh, col, 0.5)));
    // 해
    p.push(onWallL(y0 + (y1 - y0) * 0.55, y0 + (y1 - y0) * 0.75, z0 + 4, z0 + 14, 0xffe0a0, 0.6));
    // 도시 실루엣
    for (let y = y0; y < y1 - 4; y += 9) {
      const h = 8 + hash(y, a! * 7) * 24;
      p.push(onWallL(y, Math.min(y + 8, y1), z0, z0 + h, 0x2a1d3a, 0.7));
      if (hash(y, 3) > 0.35) p.push(onWallL(y + 3, y + 5, z0 + h * 0.5, z0 + h * 0.5 + 2, 0xffd38a, 0.8));
    }
    // 창살 + 창턱
    p.push(onWallL((y0 + y1) / 2 - 1.5, (y0 + y1) / 2 + 1.5, z0, z1, C.woodDark, 0.9));
    p.push(onWallL(y0, y1, (z0 + z1) / 2 - 1.2, (z0 + z1) / 2 + 1.2, C.woodDark, 0.9));
    box(p, 0, y0 - 6, z0 - 8, 7, y1 - y0 + 12, 3, C.woodLight, { right: true, left: false });

    // 바닥에 떨어지는 노을빛 (창에서 멀어질수록 옅게)
    const L = 0xff9a52;
    fillPolys(glow, [{ color: L, colors: [L, L, L, L], alpha: [0.13, 0.13, 0, 0], pts: [P(0, y0, 0), P(0, y1, 0), P(4.5 * U, y1 + 2 * U, 0), P(4.5 * U, y0 + 2 * U, 0)] }]);
  }

  // 오른쪽 벽: 메뉴판
  p.push(onWallR(10 * U, 14.2 * U, 66, 124, C.woodDark));
  p.push(onWallR(10 * U + 4, 14.2 * U - 4, 70, 120, C.dark, 0.5));
  for (let i = 0; i < 5; i++) {
    const z = 108 - i * 9;
    p.push(onWallR(10.3 * U, 10.3 * U + 40 + hash(i, 1) * 30, z, z + 2.5, 0xe8e0d0, 0.7));
    p.push(onWallR(13.4 * U, 13.9 * U, z, z + 2.5, 0xffc27a, 0.7));
  }
  // 그림 (노을 풍경)
  const ax = 15 * U;
  p.push(onWallR(ax - 4, ax + 52, 72, 120, C.woodDark));
  p.push(onWallR(ax, ax + 48, 76, 116, 0xf3e3c6, 0.5));
  p.push(onWallR(ax + 24, ax + 34, 96, 106, 0xe58a4e, 0.6));
  p.push(onWallR(ax, ax + 48, 76, 90, 0x7f9a74, 0.65));
  p.push(onWallR(ax, ax + 30, 76, 84, 0x5e7a5a, 0.7));

  // 벽등 (위로 퍼지는 빛)
  const sconce = (onL: boolean, at: number) => {
    const z = 150;
    if (onL) {
      box(p, 0, at - 5, z, 6, 10, 12, 0x3a2c26);
      box(p, 1, at - 4, z + 12, 7, 8, 5, 0xffe2b0);
      const [gx, gy] = P(4, at, z + 16);
      for (const [r, a] of [[40, 0.06], [18, 0.12]] as const) glow.fillStyle(0xffc27a, a).fillEllipse(gx, gy - r * 0.6, r * 1.2, r * 2.2);
    } else {
      box(p, at - 5, 0, z, 10, 6, 12, 0x3a2c26);
      box(p, at - 4, 1, z + 12, 8, 7, 5, 0xffe2b0);
      const [gx, gy] = P(at, 4, z + 16);
      for (const [r, a] of [[40, 0.06], [18, 0.12]] as const) glow.fillStyle(0xffc27a, a).fillEllipse(gx, gy - r * 0.6, r * 1.2, r * 2.2);
    }
  };
  sconce(true, 6 * U);
  sconce(true, 10.5 * U);
  sconce(false, 8.6 * U);
  sconce(false, 17.6 * U);

  // 시계
  {
    const cx = 7.2 * U;
    const z = 162;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      p.push(onWallR(cx + Math.cos(a) * 14 - 2, cx + Math.cos(a) * 14 + 2, z + Math.sin(a) * 14 - 2, z + Math.sin(a) * 14 + 2, C.woodDark, 0.4));
    }
    p.push(onWallR(cx - 12, cx + 12, z - 12, z + 12, C.cream, 0.5));
    p.push(onWallR(cx - 1, cx + 1, z - 1, z + 9, C.dark, 0.7));
    p.push(onWallR(cx - 1, cx + 7, z - 1, z + 1, C.dark, 0.7));
  }

  // 왼쪽 벽 작은 액자 둘
  for (const [y, c1, c2] of [[11.2 * U, 0x7fa1c9, 0xf3e3c6], [12.4 * U, 0xe58a4e, 0x5e3a78]] as const) {
    p.push(onWallL(y, y + 26, 96, 128, C.woodDark, 0.4));
    p.push(onWallL(y + 3, y + 23, 99, 125, c1, 0.6));
    p.push(onWallL(y + 3, y + 23, 99, 108, c2, 0.7));
  }

  // 네온 사인 DOIT (3x5 픽셀 글자)
  const glyphs: Record<string, string[]> = {
    D: ['##.', '#.#', '#.#', '#.#', '##.'],
    O: ['###', '#.#', '#.#', '#.#', '###'],
    I: ['###', '.#.', '.#.', '.#.', '###'],
    T: ['###', '.#.', '.#.', '.#.', '.#.'],
  };
  const neonGlow = scene.add.graphics().setDepth(-1e7 + 6).setBlendMode(Phaser.BlendModes.ADD);
  // 네온은 가끔 살짝 깜빡인다
  scene.tweens.add({ targets: neonGlow, alpha: { from: 1, to: 0.7 }, duration: 90, yoyo: true, repeat: -1, repeatDelay: 2600, ease: 'Stepped' });
  const px = 4.6;
  let gx = 2.6 * U;
  const gz = 124;
  for (const ch of 'DOIT') {
    glyphs[ch]!.forEach((line, row) =>
      [...line].forEach((cell, col) => {
        if (cell !== '#') return;
        const x = gx + col * px;
        const z = gz - row * px;
        box(p, x, 0, z, px - 0.6, 1.6, px - 0.6, C.neon);
        neonGlow.fillStyle(0xff8a3c, 0.16).fillCircle(...(P(x + px / 2, 2, z + px / 2) as [number, number]), 8);
      }),
    );
    gx += px * 4.2;
  }

  add(scene, p, -1e7);
}

// ── 가구 ───────────────────────────────────────────────────
/** 여러 칸짜리 가구를 1칸씩 잘라 그려서 캐릭터와 앞뒤가 맞게 한다 */
function sliced(scene: Phaser.Scene, f: Furniture, draw: (p: Poly[], c: number, r: number, e: { lastRow: boolean; lastCol: boolean; firstRow: boolean; firstCol: boolean }) => void, bias = 0) {
  for (let r = f.row; r < f.row + f.d; r++)
    for (let c = f.col; c < f.col + f.w; c++) {
      const p: Poly[] = [];
      draw(p, c, r, { lastRow: r === f.row + f.d - 1, lastCol: c === f.col + f.w - 1, firstRow: r === f.row, firstCol: c === f.col });
      add(scene, p, depthOf(c + 0.5, r + 0.5) + bias);
    }
}

const SHADOW: Record<Furniture['kind'], [number, number]> = {
  counter: [0.3, 0],
  bar: [0.16, 2],
  table: [0.2, 0],
  round: [0.2, 4],
  sofa: [0.32, 0],
  armchair: [0.32, 2],
  coffeeTable: [0.22, 2],
  plant: [0.26, 8],
  floorLamp: [0.18, 9],
  shelf: [0.26, 0],
};

function renderFurniture(scene: Phaser.Scene, f: Furniture, glow: Phaser.GameObjects.Graphics) {
  const [strength, inset] = SHADOW[f.kind];
  shadow(f.col * U + inset, f.row * U + inset, f.w * U - inset * 2, f.d * U - inset * 2, strength, 8);
  switch (f.kind) {
    case 'counter':
      sliced(scene, f, (p, c, r, e) => {
        const x = c * U;
        const y = r * U + 4;
        box(p, x, y, 0, U, U - 4, 32, C.wood, { top: false, left: true, right: e.lastCol });
        p.push({ color: shade(C.wood, 0.1), pts: [P(x + 3, y + U - 4, 6), P(x + U - 3, y + U - 4, 6), P(x + U - 3, y + U - 4, 28), P(x + 3, y + U - 4, 28)] });
        box(p, x - (e.firstCol ? 2 : 0), y - 2, 32, U + (e.firstCol ? 2 : 0) + (e.lastCol ? 2 : 0), U, 3, C.marble, { right: e.lastCol });
        if (c === 10) {
          box(p, x + 6, y + 4, 35, 20, 14, 18, C.metal); // 에스프레소 머신
          box(p, x + 6, y + 4, 53, 20, 14, 2, C.dark);
          box(p, x + 12, y + 18, 38, 4, 2, 4, C.dark);
        }
        if (c === 12 || c === 13) {
          box(p, x + 2, y + 4, 35, U - 4, 18, 14, 0xd6ecf2); // 쇼케이스
          for (let i = 0; i < 3; i++) box(p, x + 5 + i * 8, y + 8, 37, 5, 5, 4, [0xe8b46a, 0xd9774f, 0xf1e6d2][i]!);
        }
        if (c === 15) box(p, x + 8, y + 8, 35, 14, 12, 10, C.dark); // 계산대
        if (c === 16) for (let i = 0; i < 3; i++) box(p, x + 6 + i * 7, y + 8, 35, 5, 5, 6, C.cream); // 컵
      });
      break;
    case 'shelf':
      sliced(scene, f, (p, c, _r, e) => {
        const x = c * U;
        box(p, x, 2, 0, U, 16, 26, C.woodDark, { right: e.lastCol });
        box(p, x, 2, 26, U, 16, 2, C.woodLight, { right: e.lastCol });
        // 벽 선반 두 줄 + 소품
        for (const z of [60, 86]) {
          box(p, x, 0, z, U, 10, 2, C.woodLight, { right: e.lastCol });
          const k = hash(c, z);
          if (k < 0.45) for (let i = 0; i < 4; i++) box(p, x + 3 + i * 6, 1, z + 2, 4, 8, 10 + hash(i, c) * 5, [0xd9774f, 0x5aa9ff, 0xf5c451, 0x7ad38c][(i + c) % 4]!);
          else if (k < 0.75) {
            box(p, x + 10, 1, z + 2, 10, 8, 8, C.cream);
            box(p, x + 8, 0, z + 10, 14, 10, 6, C.green);
          } else box(p, x + 8, 2, z + 2, 8, 6, 7, 0xffffff);
        }
      });
      break;
    case 'bar':
      sliced(scene, f, (p, c, r, e) => {
        const x = c * U;
        const y = r * U;
        box(p, x + 10, y + 12, 0, 6, 8, 26, C.woodDark);
        box(p, x, y - (e.firstRow ? 0 : 0), 26, 26, U, 3, C.woodLight, { left: e.lastRow });
      });
      break;
    case 'table':
      sliced(scene, f, (p, c, r, e) => {
        const x = c * U;
        const y = r * U;
        const legs: [number, number][] = [];
        if (e.firstCol && e.firstRow) legs.push([3, 3]);
        if (e.lastCol && e.firstRow) legs.push([U - 7, 3]);
        if (e.firstCol && e.lastRow) legs.push([3, U - 7]);
        if (e.lastCol && e.lastRow) legs.push([U - 7, U - 7]);
        for (const [lx, ly] of legs) box(p, x + lx, y + ly, 0, 4, 4, 22, C.woodDark);
        box(p, x, y, 22, U, U, 4, C.woodLight, { left: e.lastRow, right: e.lastCol });
      });
      break;
    case 'round': {
      const p: Poly[] = [];
      const x = f.col * U;
      const y = f.row * U;
      box(p, x + 13, y + 13, 0, 6, 6, 22, C.dark);
      box(p, x + 8, y + 8, 0, 16, 16, 2, C.dark);
      box(p, x + 3, y + 3, 22, 26, 26, 3, C.cream);
      add(scene, p, depthOf(f.col + 0.5, f.row + 0.5));
      break;
    }
    case 'coffeeTable':
      sliced(scene, f, (p, c, r, e) => {
        box(p, c * U + (e.firstCol ? 4 : 0), r * U + 6, 0, U - (e.firstCol ? 4 : 0) - (e.lastCol ? 4 : 0), U - 12, 12, C.woodDark, { right: e.lastCol });
        box(p, c * U + (e.firstCol ? 2 : 0), r * U + 4, 12, U - (e.firstCol ? 2 : 0) - (e.lastCol ? 2 : 0), U - 8, 3, C.woodLight, { right: e.lastCol });
        if (c === f.col + 1) {
          box(p, c * U + 4, r * U + 10, 15, 6, 6, 6, C.cream);
          box(p, c * U + 16, r * U + 8, 15, 10, 12, 2, 0x5aa9ff);
        }
      });
      break;
    case 'sofa':
      sliced(
        scene,
        f,
        (p, c, r, e) => {
          const x = c * U;
          const y = r * U;
          const col = 0x8f6fc0;
          box(p, x, y + 2, 0, U, U - 4, 8, shade(col, -0.25), { right: e.lastCol });
          box(p, x + 1, y + 3, 8, U - 2, U - 10, 5, col, { right: e.lastCol });
          box(p, x, y + U - 8, 8, U, 6, 18, shade(col, -0.08), { right: e.lastCol }); // 등받이 (앞쪽)
          if (e.firstCol) box(p, x - 2, y + 2, 8, 5, U - 4, 10, shade(col, -0.12));
          if (e.lastCol) box(p, x + U - 3, y + 2, 8, 5, U - 4, 10, shade(col, -0.12));
        },
        30,
      );
      break;
    case 'armchair': {
      const p: Poly[] = [];
      const x = f.col * U;
      const y = f.row * U;
      const col = 0xd9774f;
      box(p, x + 2, y + 2, 0, U - 4, U - 4, 8, shade(col, -0.25));
      box(p, x + 3, y + 3, 8, U - 10, U - 6, 5, col);
      box(p, x + U - 8, y + 2, 8, 6, U - 4, 18, shade(col, -0.08)); // 등받이 (오른쪽)
      box(p, x + 2, y, 8, U - 8, 5, 10, shade(col, -0.12));
      box(p, x + 2, y + U - 5, 8, U - 8, 5, 10, shade(col, -0.12));
      add(scene, p, depthOf(f.col + 0.5, f.row + 0.5) + 30);
      break;
    }
    case 'plant': {
      const p: Poly[] = [];
      const cx = f.col * U + U / 2;
      const cy = f.row * U + U / 2;
      box(p, cx - 8, cy - 8, 0, 16, 16, 15, C.cream);
      box(p, cx - 7, cy - 7, 15, 14, 14, 1, 0x4a3426);
      const leaves: [number, number, number, number][] = [
        [-10, -6, 16, 12],
        [-2, -12, 22, 12],
        [-12, 2, 28, 10],
        [0, 0, 34, 12],
        [-6, -6, 44, 10],
      ];
      leaves.forEach(([dx, dy, z, s], i) => box(p, cx + dx, cy + dy, z, s, s, s * 0.8, i % 2 ? C.green : C.greenDark));
      add(scene, p, depthOf(f.col + 0.5, f.row + 0.5));
      break;
    }
    case 'floorLamp': {
      const p: Poly[] = [];
      const cx = f.col * U + U / 2;
      const cy = f.row * U + U / 2;
      box(p, cx - 6, cy - 6, 0, 12, 12, 2, C.dark);
      box(p, cx - 1.5, cy - 1.5, 2, 3, 3, 62, C.dark);
      box(p, cx - 9, cy - 9, 62, 18, 18, 14, 0xffe2b0);
      add(scene, p, depthOf(f.col + 0.5, f.row + 0.5));
          const [gx, gy] = P(cx, cy, 70);
      glow.fillStyle(0xffd59a, 0.14).fillCircle(gx, gy, 14);
      break;
    }
  }
}

function renderChair(scene: Phaser.Scene, s: Seat) {
  if (s.zone === 'sofa') return; // 소파·안락의자 자체가 자리
  const p: Poly[] = [];
  const x = s.col * U;
  const y = s.row * U;
  const stool = s.zone === 'window';
  const col = stool ? C.dark : C.woodDark;
  shadow(x + 8, y + 8, 16, 16, 0.18, 5);
  const seatZ = 12;
  box(p, x + 13, y + 13, 0, 6, 6, seatZ, col);
  box(p, x + 8, y + 8, seatZ, 16, 16, 3, stool ? 0xd9774f : C.wood);
  if (!stool) {
    // 등받이: 바라보는 반대쪽
    const back: Record<Facing, [number, number, number, number]> = {
      pr: [8, 6, 16, 3],
      nr: [8, 23, 16, 3],
      pc: [6, 8, 3, 16],
      nc: [23, 8, 3, 16],
    };
    const [bx, by, bw, bd] = back[s.facing];
    box(p, x + bx, y + by, seatZ + 3, bw, bd, 14, C.wood);
  }
  add(scene, p, depthOf(s.col + 0.5, s.row + 0.5) - 5 + (s.facing === 'nr' || s.facing === 'nc' ? 40 : 0));
}

function renderLaptop(scene: Phaser.Scene, l: CafeMap['laptops'][number], glow: Phaser.GameObjects.Graphics, topZ: number) {
  const p: Poly[] = [];
  const x = l.col * U;
  const y = l.row * U;
  const z = topZ;
  const lid = 0xb8bcc8;
  let gx = 0;
  let gy = 0;
  if (l.facing === 'pr') {
    box(p, x + 9, y + 2, z, 14, 10, 1.2, lid);
    box(p, x + 9, y + 12, z + 1, 14, 1, 10, lid);
    [gx, gy] = P(x + 16, y + 11, z + 6);
  } else if (l.facing === 'nr') {
    box(p, x + 9, y + 20, z, 14, 10, 1.2, lid);
    box(p, x + 9, y + 19, z + 1, 14, 1, 10, lid);
    p.push({ color: C.screen, pts: [P(x + 10, y + 20.1, z + 2), P(x + 22, y + 20.1, z + 2), P(x + 22, y + 20.1, z + 10), P(x + 10, y + 20.1, z + 10)] });
    [gx, gy] = P(x + 16, y + 22, z + 6);
  } else if (l.facing === 'nc') {
    box(p, x + 12, y + 9, z, 10, 14, 1.2, lid);
    box(p, x + 11, y + 9, z + 1, 1, 14, 10, lid);
    [gx, gy] = P(x + 12, y + 16, z + 6);
  } else {
    box(p, x + 2, y + 9, z, 10, 14, 1.2, lid);
    box(p, x + 12, y + 9, z + 1, 1, 14, 10, lid);
    [gx, gy] = P(x + 12, y + 16, z + 6);
  }
  add(scene, p, depthOf(l.col + 0.5, l.row + 0.5) + 2);
  glow.fillStyle(0x9cc8ff, 0.06).fillCircle(gx, gy, 10);
}

function renderPendant(scene: Phaser.Scene, pd: CafeMap['pendants'][number], glow: Phaser.GameObjects.Graphics, floorGlow: Phaser.GameObjects.Graphics) {
  const p: Poly[] = [];
  const cx = pd.col * U + U / 2;
  const cy = pd.row * U;
  box(p, cx - 0.6, cy - 0.6, 74, 1.2, 1.2, 120, C.dark);
  box(p, cx - 8, cy - 8, 62, 16, 16, 12, C.dark);
  box(p, cx - 4, cy - 4, 59, 8, 8, 3, 0xffe9b8);
  add(scene, p, depthOf(pd.col + 0.5, pd.row) + 60);
  const [hx, hy] = P(cx, cy, 58);
  glow.fillStyle(0xffd59a, 0.12).fillCircle(hx, hy, 12);
  const [fx, fy] = P(cx, cy, 0);
  for (const [r, a] of [[70, 0.05], [44, 0.06]] as const) floorGlow.fillStyle(0xffc27a, a).fillEllipse(fx, fy, r * 2, r);
}

function renderRugs(scene: Phaser.Scene, map: CafeMap) {
  const p: Poly[] = [];
  for (const r of map.rugs) {
    const x0 = r.col * U + 6;
    const y0 = r.row * U + 6;
    const x1 = (r.col + r.w) * U - 6;
    const y1 = (r.row + r.d) * U - 6;
    p.push({ color: r.border, pts: [P(x0, y0), P(x1, y0), P(x1, y1), P(x0, y1)] });
    p.push({ color: r.color, pts: [P(x0 + 6, y0 + 6), P(x1 - 6, y0 + 6), P(x1 - 6, y1 - 6), P(x0 + 6, y1 - 6)] });
    p.push({ color: shade(r.color, 0.12), pts: [P(x0 + 14, y0 + 14), P(x1 - 14, y0 + 14), P(x1 - 14, y1 - 14), P(x0 + 14, y1 - 14)] });
  }
  add(scene, p, -1e7 + 2);
}

/** 칸막이 너머 바닥은 어둠 속으로 사라지게 */
function renderOutsideFade(scene: Phaser.Scene, map: CafeMap) {
  const W = map.cols * U;
  const D = map.rows * U;
  const K = 0x0d0814;
  const far = EXT;
  const g = scene.add.graphics().setDepth(-1e7 + 6);
  const near = 14;
  const mid = 5 * U;
  fillPolys(g, [
    { color: K, colors: [K, K, K, K], alpha: [0, 0, 0.78, 0.78], pts: [P(0, D + near), P(W + near, D + near), P(W + mid, D + mid), P(0, D + mid)] },
    { color: K, pts: [P(0, D + mid), P(W + far, D + mid), P(W + far, D + far), P(0, D + far)], alpha: 0.78 },
    { color: K, colors: [K, K, K, K], alpha: [0, 0.78, 0.78, 0], pts: [P(W + near, 0), P(W + mid, 0), P(W + mid, D + mid), P(W + near, D + near)] },
    { color: K, pts: [P(W + mid, 0), P(W + far, 0), P(W + far, D + mid), P(W + mid, D + mid)], alpha: 0.78 },
  ]);
}

/** 방 앞쪽 경계: 낮은 원목 하프월 + 황동 난간 + 화분 (넘어갈 수 없는 곳을 자연스럽게 표시) */
function renderPartition(scene: Phaser.Scene, map: CafeMap) {
  const T = 8; // 두께
  const H = 26;
  const brass = 0xd9a95b;
  const piece = (c: number, r: number, alongX: boolean, last: boolean) => {
    const p: Poly[] = [];
    const x = alongX ? c * U : map.cols * U + 2;
    const y = alongX ? map.rows * U + 2 : r * U;
    const w = alongX ? U : T;
    const d = alongX ? T : U;
    box(p, x, y, 0, w, d, H, C.woodDark, { right: !alongX || last, left: alongX || last });
    box(p, x - 1, y - 1, H, w + 2, d + 2, 3, brass, { right: !alongX || last, left: alongX || last });
    shadow(x, y, w, d, 0.22, 8);
    if ((alongX ? c : r) % 4 === 2) {
      // 화분
      const px = alongX ? x + 8 : x - 6;
      const py = alongX ? y - 8 : y + 8;
      box(p, px, py, H + 3, 16, 16, 10, C.cream);
      box(p, px + 1, py + 1, H + 13, 14, 14, 9, C.green);
      box(p, px + 4, py + 3, H + 22, 8, 8, 6, C.greenDark);
    }
    add(scene, p, depthOf(alongX ? c + 0.5 : map.cols + 0.3, alongX ? map.rows + 0.3 : r + 0.5));
  };
  for (let c = 0; c < map.cols; c++) piece(c, 0, true, c === map.cols - 1);
  for (let r = 0; r < map.rows; r++) piece(0, r, false, r === map.rows - 1);
  // 모서리 기둥
  const p: Poly[] = [];
  box(p, map.cols * U, map.rows * U, 0, T + 2, T + 2, H + 6, C.woodDark);
  box(p, map.cols * U - 1, map.rows * U - 1, H + 6, T + 4, T + 4, 3, brass);
  add(scene, p, depthOf(map.cols + 0.3, map.rows + 0.3));
}

/** 살아있는 느낌: 에스프레소 머신 김, 창가 먼지 */
function renderAmbience(scene: Phaser.Scene, map: CafeMap) {
  if (!scene.textures.exists('dot')) {
    const g = scene.make.graphics({ x: 0, y: 0 }, false);
    g.fillStyle(0xffffff, 1).fillCircle(4, 4, 4);
    g.generateTexture('dot', 8, 8);
    g.destroy();
  }
  // 김: 에스프레소 머신 위
  const [sx, sy] = P(10 * U + 16, 1 * U + 11, 56);
  scene.add
    .particles(sx, sy, 'dot', {
      lifespan: 2200,
      speedY: { min: -14, max: -8 },
      speedX: { min: -3, max: 3 },
      scale: { start: 0.5, end: 1.6 },
      alpha: { start: 0.22, end: 0 },
      frequency: 260,
      tint: 0xfff4e6,
    })
    .setDepth(1e5);
  // 창가 빛 속 먼지
  for (const [a, b] of [
    [2.5, 5.5],
    [6.5, 9.5],
  ] as const) {
    const [x0, y0] = P(1.2 * U, a * U, 20);
    const [x1, y1] = P(3 * U, b * U, 110);
    scene.add
      .particles(0, 0, 'dot', {
        x: { min: Math.min(x0, x1), max: Math.max(x0, x1) },
        y: { min: Math.min(y0, y1), max: Math.max(y0, y1) },
        lifespan: 5000,
        speedX: { min: -2, max: 2 },
        speedY: { min: -3, max: 1 },
        scale: { min: 0.15, max: 0.35 },
        alpha: { values: [0, 0.5, 0], interpolation: 'linear' },
        frequency: 380,
        tint: 0xffd8a8,
        blendMode: 'ADD',
      })
      .setDepth(1e6 - 1);
  }
  void map;
}

/** 카페 전체를 그린다. 빛 번짐 레이어는 맨 위에 더하기 합성으로 얹는다. */
export function renderCafe(scene: Phaser.Scene, map: CafeMap) {
  // 공중의 작은 빛(전구, 화면)은 맨 위, 바닥에 고이는 빛은 가구 아래
  const glow = scene.add.graphics().setDepth(1e6).setBlendMode(Phaser.BlendModes.ADD);
  const floorGlow = scene.add.graphics().setDepth(-1e7 + 5).setBlendMode(Phaser.BlendModes.ADD);
  shadowLayer = scene.add.graphics().setDepth(-1e7 + 4);
  renderShell(scene, map, floorGlow);
  renderRugs(scene, map);
  renderOutsideFade(scene, map);
  renderPartition(scene, map);
  renderAmbience(scene, map);
  for (const f of map.furniture) renderFurniture(scene, f, glow);
  for (const s of map.seats) renderChair(scene, s);
  for (const l of map.laptops) renderLaptop(scene, l, glow, map.furniture.find((f) => f.kind === 'bar' && f.col === l.col) ? 29 : map.furniture.some((f) => f.kind === 'round' && f.col === l.col && f.row === l.row) ? 25 : 26);
  for (const pd of map.pendants) renderPendant(scene, pd, glow, floorGlow);
  return glow;
}

/** 씬 전체 크기 (카메라 맞춤용) */
export function cafeBounds(map: CafeMap) {
  const W = map.cols * U;
  const D = map.rows * U;
  const left = P(0, D)[0];
  const right = P(W, 0)[0];
  const top = P(0, 0, WALL_H)[1];
  const bottom = P(W, D)[1];
  return { left, right, top, bottom, cx: (left + right) / 2, cy: (top + bottom) / 2, w: right - left, h: bottom - top };
}

export { project };
