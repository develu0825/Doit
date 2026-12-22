import Phaser from 'phaser';
import { UNIT, depthOf, fillPolys, project, shade, boxPolys, softShadow, type BoxFaces, type Poly, type Pt } from '../iso';
import { bakeStatic, markStatic, trackBounds } from '../bake';
import type { CafeMap, Furniture } from './cafe';
import { createRainWindows } from './rainWindow';
import { GlowLayer } from './glow';
import { createNeonSign } from './neonSign';
import { FACING_DELTA } from './types';
import type { Facing, Seat } from './types';

const U = UNIT;
const WALL_H = 150;
/** 화면을 꽉 채우려고 벽·바닥을 방 밖으로 늘린 길이 */
const EXT = 7 * 32;
const WALL_FULL = 560;
const WALL_T = 10;


const C = {
  floor: 0xbf8a58,
  slabL: 0x6f4a33,
  slabR: 0x573a28,
  wallL: 0xf1d9b8,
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

/** 계단통 오른쪽·앞쪽 바닥 (계단보다 나중에 그린다) */
let pendingPostFloor: Poly[] | null = null;

/** 칸막이 너머 어둠의 진하기 (renderOutsideFade 와 같은 식) */
function fadeAt(map: CafeMap, x: number, y: number): number {
  const W = map.cols * U;
  const D = map.rows * U;
  const near = 14;
  const mid = 5 * U;
  const d = Math.max(y - D, x - W);
  if (d <= near) return 0;
  return 0.78 * Math.min(1, (d - near) / (mid - near));
}

/** 창 유리(실시간 비)와 그 위 창살은 벽 다음 순서로 얹는다 */
let pendingWindows: { windows: [number, number][]; z0: number; z1: number; frame: Poly[] } | null = null;

/** 바닥 그림자 레이어 (바닥 위, 가구 아래) */
let shadowLayer: Phaser.GameObjects.Graphics | null = null;
function shadow(x: number, y: number, w: number, d: number, strength = 0.26, spread = 7) {
  if (lift > 0) return; // 다락 위 그림자는 생략 (바닥 그림자 레이어에 그리면 다락 아래에 깔린다)
  if (shadowLayer) fillPolys(shadowLayer, softShadow(x, y, w, d, strength, spread));
}

/** 다락 위에 놓이는 것들은 그 높이만큼 위로 올려 그리고, 다락 바닥보다 앞에 정렬한다 */
let lift = 0;
const liftPolys = (polys: Poly[], z: number): Poly[] => (z ? polys.map((p) => ({ ...p, pts: p.pts.map(([x, y]) => [x, y - z] as Pt) })) : polys);

function add(scene: Phaser.Scene, polys: Poly[], depth: number) {
  const g = markStatic(scene.add.graphics());
  fillPolys(g, liftPolys(polys, lift));
  g.setDepth(depth + lift * 2);
  return g;
}

function hash(a: number, b: number) {
  let h = (a * 374761393 + b * 668265263) ^ 0x5bd1e995;
  h = (h ^ (h >>> 13)) * 1274126177;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

// ── 방 껍데기: 바닥 판, 마루, 벽, 창문 ───────────────────────
function renderShell(scene: Phaser.Scene, map: CafeMap, glow: GlowLayer) {
  const W = map.cols * U;
  const D = map.rows * U;
  const p: Poly[] = [];

  // 마루: 가로로 긴 널빤지. 방 밖(칸막이 너머)까지 깔아서 화면을 채우고, 바깥은 어둡게.
  // 내려가는 계단통이 있으면: 구멍 칸은 비우고, 구멍 오른쪽·앞쪽 바닥은 계단보다 나중에 그려서 계단을 가리게 한다.
  const FW = W + EXT;
  const FD = D + EXT;
  const rowsAll = Math.ceil(FD / U);
  const colsAll = Math.ceil(FW / U);
  const pit = map.stairsGate.up ? null : { c0: map.stairsGate.cols[0], c1: map.stairsGate.cols[1], r0: map.rows, r1: map.rows + 3 };
  const inPit = (c: number, r: number) => !!pit && c >= pit.c0 && c <= pit.c1 && r >= pit.r0 && r <= pit.r1;
  const inPost = (c: number, r: number) => !!pit && !inPit(c, r) && c >= pit.c0 && c <= pit.c1 + 6 && r >= pit.r0 && r <= pit.r1 + 6;
  const post: Poly[] = [];
  // 마루는 Canvas 2D 로 평면에 그린 뒤 아이소 바닥면으로 한 번에 투영한다 (수천 개 다각형 대신 이미지 한 장)
  const RES = 2;
  const OUT = 2;
  const floorKey = `floor-${map.floor}`;
  const floorCached = scene.textures.exists(floorKey); // 층마다 한 번만 그린다
  const cw = Math.ceil(FW * RES);
  const ch = Math.ceil(FD * RES);
  const plane = document.createElement('canvas');
  plane.width = floorCached ? 1 : cw;
  plane.height = floorCached ? 1 : ch;
  const pc = plane.getContext('2d')!;
  const css = (c: number) => '#' + c.toString(16).padStart(6, '0');
  for (let r = 0; r < rowsAll; r++) {
    for (let c = 0; c < colsAll; c++) {
      const outside = r >= map.rows || c >= map.cols;
      if (inPit(c, r)) continue;
      const toPost = inPost(c, r);
      const x0 = c * U;
      const x1 = (c + 1) * U;
      // 바깥 바닥은 칸막이에서 멀어질수록 어둠 속으로 (뒤에 얹는 조각은 어둠 레이어 위라 미리 어둡게)
      const fade = toPost ? fadeAt(map, (c + 0.5) * U, (r + 0.5) * U) : 0;
      for (let half = 0; half < 2; half++) {
        const y0 = r * U + half * (U / 2);
        // 2칸짜리 널빤지 느낌: 줄마다 이음새 위치를 엇갈리게
        const plank = Math.floor((c + (r * 2 + half) % 2) / 2);
        const base = shade(C.floor, (hash(plank * 7 + half * 31, r) - 0.5) * 0.08 - (outside ? 0.16 : 0));
        const color = fade ? shade(base, -fade) : base;
        const seamStart = (c + (r * 2 + half) % 2) % 2 === 0;
        if (toPost) {
          post.push({ color, pts: [P(x0, y0), P(x1, y0), P(x1, y0 + U / 2), P(x0, y0 + U / 2)] });
          post.push({ color: shade(color, -0.16), pts: [P(x0, y0 + U / 2 - 0.6), P(x1, y0 + U / 2 - 0.6), P(x1, y0 + U / 2), P(x0, y0 + U / 2)] });
          if (seamStart) post.push({ color: shade(color, -0.12), pts: [P(x0, y0), P(x0 + 0.6, y0), P(x0 + 0.6, y0 + U / 2), P(x0, y0 + U / 2)] });
          continue;
        }
        if (floorCached) continue;
        pc.fillStyle = css(color);
        pc.fillRect(x0 * RES, y0 * RES, U * RES + 0.5, (U / 2) * RES + 0.5);
        pc.fillStyle = css(shade(color, -0.16));
        pc.fillRect(x0 * RES, (y0 + U / 2 - 0.6) * RES, U * RES + 0.5, 0.6 * RES);
        if (seamStart) {
          pc.fillStyle = css(shade(color, -0.12));
          pc.fillRect(x0 * RES, y0 * RES, 0.6 * RES, (U / 2) * RES);
        }
      }
    }
  }
  {
    // 평면 (x, y) → 화면 (x - y, (x + y) / 2)
    const minX = -FD;
    const minY = 0;
    const tw = Math.ceil((FW + FD) * OUT);
    const th = Math.ceil(((FW + FD) / 2) * OUT);
    if (!floorCached) {
      const tex = scene.textures.createCanvas(floorKey, tw, th)!;
      const t = tex.context;
      t.imageSmoothingEnabled = true;
      t.setTransform(OUT / RES, OUT / (2 * RES), -OUT / RES, OUT / (2 * RES), -minX * OUT, -minY * OUT);
      t.drawImage(plane, 0, 0);
      tex.refresh();
    }
    scene.add.image(minX, minY, floorKey).setOrigin(0, 0).setDisplaySize(FW + FD, (FW + FD) / 2).setDepth(-1e7 - 1);
  }
  if (post.length) pendingPostFloor = post;

  // 벽 안쪽 면: 화면 위와 양옆 끝까지. 바닥 쪽은 살짝, 천장 쪽은 많이 어둡게
  const wallQuads = (col: number, plane: 'L' | 'R') => {
    const len = plane === 'L' ? FD : FW;
    const q = (z0: number, z1: number, c0: number, c1: number): Poly => {
      const pts = plane === 'L' ? [P(0, 0, z0), P(0, len, z0), P(0, len, z1), P(0, 0, z1)] : [P(0, 0, z0), P(len, 0, z0), P(len, 0, z1), P(0, 0, z1)];
      return { color: c0, pts, colors: [c0, c0, c1, c1] };
    };
    p.push(q(0, 24, shade(col, -0.16), col));
    p.push(q(24, WALL_H + 20, col, shade(col, -0.04)));
    p.push(q(WALL_H + 20, 400, shade(col, -0.04), shade(col, -0.42)));
    p.push(q(400, WALL_FULL, shade(col, -0.42), shade(col, -0.6)));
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

  // 창문: 바깥은 비 내리는 밤 도시 (rainWindow.ts 가 실시간으로 그린다)
  const windows: [number, number][] = map.windows.map(([a, b]) => [a * U, b * U]);
  const WZ0 = 40;
  const WZ1 = 214;
  const frame: Poly[] = [];
  for (const [y0, y1] of windows) {
    // 바깥 틀 (벽에 박힌 두꺼운 원목)
    p.push(onWallL(y0 - 6, y1 + 6, WZ0 - 7, WZ1 + 6, C.woodDark));
    // 유리 위에 얹는 창살, 창턱, 안쪽 그늘
    const mid = (y0 + y1) / 2;
    frame.push(onWallL(mid - 1.6, mid + 1.6, WZ0, WZ1, C.woodDark, 1));
    frame.push(onWallL(y0, y1, WZ0 + (WZ1 - WZ0) * 0.62 - 1.3, WZ0 + (WZ1 - WZ0) * 0.62 + 1.3, C.woodDark, 1));
    frame.push({ color: 0x000000, colors: [0, 0, 0, 0], alpha: [0.35, 0.35, 0, 0], pts: [P(1, y0, WZ1), P(1, y1, WZ1), P(1, y1, WZ1 - 10), P(1, y0, WZ1 - 10)] });
    frame.push(...boxPolys(0, y0 - 6, WZ0 - 9, 8, y1 - y0 + 12, 3, C.woodLight, { right: true, left: false }));

    // 바닥에 떨어지는 창빛: 비 오는 밤이라 차가운 푸른빛
    const L = 0x8fb0e0;
    fillPolys(glow.g, [{ color: L, colors: [L, L, L, L], alpha: [0.1, 0.1, 0, 0], pts: [P(0, y0, 0), P(0, y1, 0), P(4.5 * U, y1 + 2 * U, 0), P(4.5 * U, y0 + 2 * U, 0)] }]);
  }
  pendingWindows = { windows, z0: WZ0, z1: WZ1, frame };

  // 벽등 (위로 퍼지는 빛)
  const sconce = (onL: boolean, at: number) => {
    const z = 150;
    if (onL) {
      box(p, 0, at - 5, z, 6, 10, 12, 0x3a2c26);
      box(p, 1, at - 4, z + 12, 7, 8, 5, 0xffe2b0);
      const [gx, gy] = P(4, at, z + 16);
      glow.fillStyle(0xffc27a, 0.18).fillEllipse(gx, gy - 20.0, 48.0, 80);
    } else {
      box(p, at - 5, 0, z, 10, 6, 12, 0x3a2c26);
      box(p, at - 4, 1, z + 12, 8, 7, 5, 0xffe2b0);
      const [gx, gy] = P(at, 4, z + 16);
      glow.fillStyle(0xffc27a, 0.18).fillEllipse(gx, gy - 20.0, 48.0, 80);
    }
  };
  sconce(true, 6 * U);
  sconce(true, 10.4 * U);

  if (map.kind === 'cafe') {
    // 오른쪽 벽: 메뉴판
    p.push(onWallR(10 * U, 14.2 * U, 66, 124, C.woodDark));
    p.push(onWallR(10 * U + 4, 14.2 * U - 4, 70, 120, C.dark, 0.5));
    for (let i = 0; i < 5; i++) {
      const z = 108 - i * 9;
      p.push(onWallR(10.3 * U, 10.3 * U + 40 + hash(i, 1) * 30, z, z + 2.5, 0xe8e0d0, 0.7));
      p.push(onWallR(13.2 * U, 13.7 * U, z, z + 2.5, 0xffc27a, 0.7));
    }
    // 그림 (노을 풍경)
    const ax = 15 * U;
    p.push(onWallR(ax - 4, ax + 52, 72, 120, C.woodDark));
    p.push(onWallR(ax, ax + 48, 76, 116, 0xf3e3c6, 0.5));
    p.push(onWallR(ax + 24, ax + 34, 96, 106, 0xe58a4e, 0.6));
    p.push(onWallR(ax, ax + 48, 76, 90, 0x7f9a74, 0.65));
    p.push(onWallR(ax, ax + 30, 76, 84, 0x5e7a5a, 0.7));
    sconce(false, 8.6 * U);
    // 그림 오른쪽 벽: 벽걸이 어항 (수초·바위만, 물고기 없음)
    renderAquarium(p, glow, 17.1 * U, 19.4 * U);
    // 시계: 실제 시각을 따라간다
    createWallClock(scene, 7.2 * U, 162);
    // 왼쪽 벽 작은 액자 둘 (문 옆)
    for (const [y, c1, c2] of [[10.05 * U, 0x7fa1c9, 0xf3e3c6], [10.85 * U, 0xe58a4e, 0x5e3a78]] as const) {
      p.push(onWallL(y, y + 20, 92, 118, C.woodDark, 0.4));
      p.push(onWallL(y + 3, y + 17, 95, 115, c1, 0.6));
      p.push(onWallL(y + 3, y + 17, 95, 102, c2, 0.7));
    }
    // 네온사인: 10,000개 문구가 20분마다 바뀐다
    createNeonSign(scene, 1.2 * U, 6.8 * U, 108, 136, -1e7 + 6);
  } else {
    // 라운지: 낮은 장 위 큰 그림 (따뜻한 추상화) + 책장 위 벽등
    const gx0 = 6.3 * U;
    const gx1 = 9.7 * U;
    p.push(onWallR(gx0 - 4, gx1 + 4, 52, 136, 0x3a2c26, 0.3));
    p.push(onWallR(gx0, gx1, 56, 132, 0xefe4d2, 0.5));
    p.push(onWallR(gx0 + 8, gx0 + 52, 64, 120, 0xc8643f, 0.6));
    p.push(onWallR(gx0 + 40, gx1 - 10, 82, 126, 0x2c3e5c, 0.65));
    p.push(onWallR(gx0 + 30, gx0 + 70, 60, 76, 0xc9a04a, 0.7));
    p.push(onWallR(gx1 - 30, gx1 - 14, 100, 116, 0xf0e0c0, 0.75));
    // 작은 액자 둘 (책장 사이 벽)
    p.push(onWallR(10.1 * U, 10.75 * U, 96, 120, 0x3a2c26, 0.4));
    p.push(onWallR(10.1 * U + 2, 10.75 * U - 2, 98, 118, 0x8fb08a, 0.6));
    p.push(onWallR(10.1 * U, 10.75 * U, 62, 86, 0x3a2c26, 0.4));
    p.push(onWallR(10.1 * U + 2, 10.75 * U - 2, 64, 84, 0xe6b07a, 0.6));
    sconce(false, 3.5 * U);
    sconce(false, 12.5 * U);
  }

  // 문: 나가면 오늘 기록 저장 + 로그아웃
  if (map.door) renderDoor(p, glow, map.door[0] * U, map.door[1] * U);

  add(scene, p, -1e7);
  if (pendingWindows) {
    createRainWindows(scene, pendingWindows.windows, pendingWindows.z0, pendingWindows.z1, -1e7 + 0.5);
    add(scene, pendingWindows.frame, -1e7 + 1);
    pendingWindows = null;
  }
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
  bookcase: [0.26, 0],
  credenza: [0.26, 0],
  daybed: [0.3, 0],
  beanbag: [0.3, 3],
};

function renderFurniture(scene: Phaser.Scene, f: Furniture, glow: GlowLayer, z = 0) {
  lift = z;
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
        if (c === 11 || c === 12) {
          box(p, x + 2, y + 4, 35, U - 4, 18, 14, 0xd6ecf2); // 쇼케이스
          for (let i = 0; i < 3; i++) box(p, x + 5 + i * 8, y + 8, 37, 5, 5, 4, [0xe8b46a, 0xd9774f, 0xf1e6d2][i]!);
        }
        if (c === 14) box(p, x + 8, y + 8, 35, 14, 12, 10, C.dark); // 계산대
        if (c === 9) for (let i = 0; i < 3; i++) box(p, x + 6 + i * 7, y + 8, 35, 5, 5, 6, C.cream); // 컵
      });
      break;
    case 'bookcase':
      // 제대로 된 책장: 뒤판 → (왼쪽 옆판) → 선반·책 → (오른쪽 옆판) → 윗판 순서로 그려 마감을 깔끔하게
      sliced(scene, f, (p, c, _r, e) => {
        const x = c * U;
        const H = 112;
        const D = 15;
        const wood = 0x7a5236;
        const edge = shade(wood, 0.12);
        box(p, x, 0, 0, U, 2, H, shade(wood, -0.3), { top: false, right: false }); // 뒤판: 앞을 보는 면이 책 뒤 배경
        box(p, x, 0, 0, U, D, 4, shade(wood, -0.1), { right: e.lastCol }); // 걸레받이
        // 왼쪽 옆판: 보이는 건 안쪽 면(책 쪽)이라 그 면을 칠한다. 선반·책보다 먼저 그려서 뒤로 깔린다
        if (e.firstCol) box(p, x, 0, 0, 2, D, H, shade(wood, -0.15));
        const families = [
          [0x2f6b5e, 0x3d7d6e, 0x245a4e],
          [0x2c4a7a, 0x3a5c90, 0x223c66],
          [0xefe3c8, 0xe2d3b2, 0xf5ecda],
          [0xb5483a, 0xc75a46, 0x9a3a2e],
          [0xd9a13b, 0xe6b450, 0xc48c2c],
          [0xc77a8a, 0xd68e9c, 0xb06676],
        ];
        for (let shelf = 0; shelf < 5; shelf++) {
          const z = 4 + shelf * 21.5;
          box(p, x + (e.firstCol ? 2 : 0), 2, z, U - (e.firstCol ? 2 : 0) - (e.lastCol ? 2 : 0), D - 2, 1.6, wood, { right: false });
          box(p, x + (e.firstCol ? 2 : 0), D - 0.6, z, U - (e.firstCol ? 2 : 0) - (e.lastCol ? 2 : 0), 0.6, 1.6, edge, { top: false, right: false });
          const zz = z + 1.6;
          const k = hash(c * 13, shelf * 7);
          if (k < 0.16) {
            // 책 몇 권 + 작은 화분 묶음
            for (let b = 0; b < 3; b++) box(p, x + 4 + b * 3, 3, zz, 2.7, 10, 13 + b, families[1]![b]!);
            box(p, x + 17, 4, zz, 8, 8, 7, 0xece6dc);
            box(p, x + 16, 3, zz + 7, 10, 10, 6, C.green);
            continue;
          }
          if (k > 0.84) {
            // 눕혀 쌓은 책 + 세운 책 몇 권
            const fam = families[Math.floor(hash(c, shelf) * families.length)]!;
            for (let i = 0; i < 3; i++) box(p, x + 4 + (i % 2), 3, zz + i * 2.6, 13, 10, 2.4, fam[i]!);
            for (let b = 0; b < 3; b++) box(p, x + 20 + b * 3, 3, zz, 2.7, 10, 14, families[3]![b]!);
            continue;
          }
          // 같은 계열 책 묶음 (사이에 살짝 여유)
          let bx = 3 + hash(shelf, c) * 2;
          const groups = k < 0.55 ? 1 : 2;
          for (let gi = 0; gi < groups && bx < U - 6; gi++) {
            const fam = families[Math.floor(hash(c * 3 + gi, shelf + 5) * families.length)]!;
            const n = 4 + Math.floor(hash(gi + shelf, c) * 3);
            const baseH = 13 + hash(c + gi, shelf * 2) * 4;
            for (let b = 0; b < n && bx < U - 4; b++) {
              const bw = 2.3 + hash(bx * 5, shelf) * 1;
              box(p, x + bx, 3, zz, bw, 10, baseH + (hash(b, c + gi) - 0.5) * 2, fam[b % 3]!);
              bx += bw + 0.25;
            }
            bx += 3 + hash(gi, c) * 3;
          }
        }
        if (e.lastCol) box(p, x + U - 2, 0, 0, 2, D, H, wood);
        box(p, x, 0, H, U, D, 2.5, edge, { right: e.lastCol }); // 윗판
      });
      break;
    case 'credenza':
      sliced(scene, f, (p, c, _r, e) => {
        const x = c * U;
        box(p, x, 2, 0, U, 18, 30, 0x7a5236, { right: e.lastCol });
        // 문짝 줄눈과 손잡이
        if (!e.firstCol) p.push({ color: 0x5a3a26, pts: [P(x, 20.2, 4), P(x + 0.8, 20.2, 4), P(x + 0.8, 20.2, 28), P(x, 20.2, 28)] });
        box(p, x + U / 2 - 1, 20, 16, 2, 0.6, 5, 0xd9a95b);
        box(p, x, 2, 30, U, 18, 2, 0xa8784e, { right: e.lastCol });
        const top = 32;
        const k = c - f.col;
        if (k === 0) {
          // 레코드 플레이어
          box(p, x + 4, 5, top, 22, 13, 4, 0x3a2c26);
          box(p, x + 7, 7, top + 4, 11, 9, 0.6, 0x111116);
          box(p, x + 11, 10, top + 4.6, 3, 3, 0.4, 0xd8433a);
          box(p, x + 21, 6, top + 4, 2, 9, 1.4, 0xb9b8bf);
        } else if (k === 1) {
          box(p, x + 6, 6, top, 4, 9, 18, 0x2c3e5c); // 세워 둔 LP
          box(p, x + 10.5, 6, top, 4, 9, 18, 0xe8dcc6);
          box(p, x + 18, 7, top, 9, 9, 12, 0xf1ece4); // 화병
          box(p, x + 20, 9, top + 12, 5, 5, 9, 0x6f8f6a);
        } else if (k === 2) {
          for (let i = 0; i < 3; i++) box(p, x + 8 + (i % 2), 6, top + i * 3, 16, 11, 2.8, [0x9a5a3a, 0xe8dcc6, 0x3e5a48][i]!);
          box(p, x + 12, 9, top + 9, 6, 6, 4, 0xc9a04a);
        } else {
          box(p, x + 8, 7, top, 10, 10, 6, 0xf1ece4);
          box(p, x + 7, 6, top + 6, 12, 12, 9, C.green);
          box(p, x + 10, 9, top + 15, 6, 6, 5, C.greenDark);
        }
      });
      break;
    case 'shelf':
      // 낮은 진열장 + 떠 있는 선반. 물건은 하나씩 두지 않고 3~4개씩 높낮이를 섞어 묶는다
      sliced(scene, f, (p, c, _r, e) => {
        const x = c * U;
        const k = c - f.col;
        box(p, x, 2, 0, U, 16, 26, C.woodDark, { right: e.lastCol });
        box(p, x, 2, 26, U, 16, 2, C.woodLight, { right: e.lastCol });
        const t = 28;
        const books = (bx: number, by: number, z: number, cols: number[], lean = false) => {
          let xx = bx;
          cols.forEach((cc, i) => {
            const bw = 2.6 + (i % 3) * 0.4;
            box(p, x + xx, by, z, bw, 8, 12 + ((i * 7) % 4), cc, { right: false });
            xx += bw + 0.3;
          });
          if (lean) box(p, x + xx + 0.5, by, z, 2.4, 8, 10, cols[0]!, { right: false });
        };
        if (k === 0) {
          // 트로피(높음) + 눕힌 책 두 권(낮음) + 메달 상자
          box(p, x + 4, 5, t, 12, 11, 2.6, 0x2c4a7a);
          box(p, x + 5, 5.5, t + 2.6, 10, 10, 2.6, 0xefe3c8);
          box(p, x + 7, 8, t + 5.2, 6, 5, 1.5, 0x3a2c26);
          box(p, x + 8.5, 9, t + 6.7, 3, 3, 4, 0xb8924a);
          box(p, x + 7.5, 8, t + 10.7, 5, 5, 5, 0xd9b25e);
          box(p, x + 19, 7, t, 7, 6, 4, 0x9a3a2e);
        } else if (k === 1) {
          // 원두 봉투(중간) + 유리병(낮음) + 작은 컵
          box(p, x + 3, 6, t, 9, 6, 14, 0xe8dcc6);
          box(p, x + 3, 6, t + 14, 9, 6, 2, 0xb5483a);
          box(p, x + 14, 7, t, 7, 7, 10, 0xc9d8de);
          box(p, x + 14.5, 7.5, t + 1, 6, 6, 5, 0x5a3a26);
          box(p, x + 14, 7, t + 10, 7, 7, 1.5, 0x3a2c26);
          box(p, x + 23, 9, t, 5, 5, 5, 0xf1ece4);
        } else if (k === 2) {
          // 유칼립투스 화병(높음) + 캔들(낮음) + 작은 그릇
          box(p, x + 8, 7, t, 9, 9, 15, 0xece6dc);
          box(p, x + 10, 9, t + 15, 5, 5, 3, 0xece6dc);
          const stems: [number, number, number][] = [
            [10.5, 9.5, 14],
            [12.5, 10.5, 18],
            [11.5, 11.5, 11],
          ];
          for (const [sx, sy, h] of stems) box(p, x + sx, sy, t + 18, 1, 1, h, 0x6b5a3a);
          for (const [sx, sy, h] of stems) box(p, x + sx - 1.5, sy - 1.5, t + 18 + h, 4, 4, 3, 0x7f9a74);
          box(p, x + 20, 7, t, 6, 6, 7, 0xf1ece4);
          box(p, x + 22.5, 9.5, t + 7, 1, 1, 2, 0xffd59a);
          box(p, x + 2, 9, t, 5, 5, 3, 0xc77a8a);
        } else if (k === 4) {
          // 책 더미(낮음) + 기대 둔 액자(중간) + 작은 화분(중간)
          for (let i = 0; i < 3; i++) box(p, x + 2 + (i % 2), 5, t + i * 3, 14, 11, 2.8, [0x2f6b5e, 0xefe3c8, 0xb5483a][i]!);
          box(p, x + 18, 4, t, 2, 9, 15, 0x3a2c26);
          box(p, x + 18.2, 5, t + 2, 2, 7, 11, 0xd9c6ad, { top: false, left: false });
          box(p, x + 22, 8, t, 7, 7, 6, 0xece6dc);
          box(p, x + 21, 7, t + 6, 9, 9, 6, C.green);
        }

        // 떠 있는 선반
        const z = 76;
        box(p, x, 0, z, U, 10, 2, C.woodLight, { right: e.lastCol });
        const zz = z + 2;
        if (k === 0) {
          // 책 한 줄 + 북엔드 + 작은 식물
          books(3, 1, zz, [0x2f6b5e, 0x2c4a7a, 0xefe3c8, 0xb5483a, 0xd9a13b, 0xc77a8a]);
          box(p, x + 23, 1, zz, 2, 8, 10, 0x3a2c26);
          box(p, x + 26, 2, zz, 5, 6, 5, 0xece6dc);
          box(p, x + 25.5, 1.5, zz + 5, 6, 7, 4, C.green);
        } else if (k === 2) {
          // 겹쳐 세운 액자 둘 + 작은 도자기
          box(p, x + 4, 1, zz, 2, 8, 18, 0x3a2c26);
          box(p, x + 4.2, 2, zz + 2, 2, 6, 14, 0xe6b07a, { top: false, left: false });
          box(p, x + 9, 2, zz, 2, 7, 12, 0xd9c6ad);
          box(p, x + 9.2, 3, zz + 1.5, 2, 5, 9, 0x8fb08a, { top: false, left: false });
          box(p, x + 16, 2, zz, 7, 7, 8, 0xb8643f);
          box(p, x + 25, 3, zz, 4, 4, 4, 0xefe3c8);
        } else if (k === 4) {
          // 기대 꽂은 책 몇 권 + 식물 + 작은 액자
          books(2, 1, zz, [0xd9a13b, 0x2c4a7a, 0xefe3c8], true);
          box(p, x + 16, 2, zz, 7, 7, 7, 0xece6dc);
          box(p, x + 15, 1, zz + 7, 9, 9, 6, C.green);
          box(p, x + 26, 1, zz, 2, 8, 12, 0x3a2c26);
          box(p, x + 26.2, 2, zz + 2, 2, 6, 8, 0xc77a8a, { top: false, left: false });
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
      // 두 사람 노트북이 안 겹치게 상판을 한 칸보다 크게
      box(p, x + 13, y + 13, 0, 6, 6, 22, C.dark);
      box(p, x + 6, y + 6, 0, 20, 20, 2, C.dark);
      box(p, x - 5, y - 5, 22, 42, 42, 3, C.cream);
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
    case 'sofa': {
      // 한 장으로 그린다 (조각 이음새가 안 보이게). 등받이는 앉은 사람 뒤쪽(-row)
      const p: Poly[] = [];
      const x = f.col * U;
      const y = f.row * U;
      const w = f.w * U;
      const col = 0x6f7a55;
      // 1인 소파와 같은 짜임: 뒤에 통짜 등받이, 그 앞으로 낮은 팔걸이, 사이에 방석
      const arm = 5;
      const back = 6;
      box(p, x + 1, y + 3, 0, w - 2, U - 6, 8, shade(col, -0.25));
      box(p, x + 1, y + 3, 8, w - 2, back, 17, shade(col, -0.06));
      box(p, x + 1, y + 3 + back, 8, arm, U - 6 - back, 9, shade(col, -0.1));
      const gap = 1;
      const cw = (w - 2 - arm * 2 - gap * (f.w - 1)) / f.w;
      for (let i = 0; i < f.w; i++) box(p, x + 1 + arm + i * (cw + gap), y + 3 + back, 8, cw, U - 6 - back, 5, col);
      box(p, x + w - 1 - arm, y + 3 + back, 8, arm, U - 6 - back, 9, shade(col, -0.1));
      add(scene, p, depthOf(f.col + 0.5, f.row + 0.5) - 20);
      break;
    }
    case 'armchair': {
      // 1인 소파. 뒤에서 앞으로 그린다 (등받이는 앉은 사람 뒤쪽)
      const p: Poly[] = [];
      const X = f.col * U + 3;
      const Y = f.row * U + 3;
      const S = U - 6;
      const col = 0xb86a44;
      const arm = shade(col, -0.1);
      box(p, X, Y, 0, S, S, 8, shade(col, -0.25));
      if (f.facing === 'nr') {
        // -row 쪽을 본다: 등받이는 +row(카메라 쪽)
        box(p, X, Y, 8, 5, S - 6, 9, arm);
        box(p, X + 5, Y, 8, S - 10, S - 6, 5, col);
        box(p, X + S - 5, Y, 8, 5, S - 6, 9, arm);
        box(p, X, Y + S - 6, 8, S, 6, 17, shade(col, -0.06));
      } else {
        // -col 쪽을 본다: 등받이는 +col
        box(p, X, Y, 8, S - 6, 5, 9, arm);
        box(p, X, Y + 5, 8, S - 6, S - 10, 5, col);
        box(p, X + S - 6, Y, 8, 6, S, 17, shade(col, -0.06));
        box(p, X, Y + S - 5, 8, S - 6, 5, 9, arm);
      }
      add(scene, p, depthOf(f.col + 0.5, f.row + 0.5) - 20);
      break;
    }
    case 'daybed': {
      // 긴 소파(데이베드): 낮은 틀 + 매트리스 + 뒤쪽 등받이 + 머리 쪽(+col) 베개. 누운 사람이 위에 얹히도록 한 덩어리로 낮게
      const p: Poly[] = [];
      const x = f.col * U;
      const y = f.row * U;
      const w = f.w * U;
      const col = 0x6f7f9a;
      box(p, x + 2, y + 3, 0, w - 4, U - 6, 6, 0x5a3c28);
      box(p, x + 2, y + 3, 6, w - 4, 5, 15, shade(col, -0.12)); // 등받이
      box(p, x + 2, y + 8, 6, w - 4, U - 11, 5, col); // 매트리스 (윗면 11)
      box(p, x + w - 12, y + 10, 11, 8, U - 15, 3, 0xefe3c8); // 베개
      box(p, x + 8, y + 9, 11, 10, U - 13, 1.2, 0xc9a04a); // 발치 담요
      add(scene, p, depthOf(f.col + 0.5, f.row + 0.5) - 20);
      break;
    }
    case 'beanbag': {
      // 빈백: 푹 꺼진 자루. 앉는 자리(윗면 6) 뒤로 등받이처럼 불룩하게
      const p: Poly[] = [];
      const x = f.col * U;
      const y = f.row * U;
      const col = f.facing === 'nc' ? 0xb5683f : 0x5f7f6a;
      box(p, x + 3, y + 3, 0, U - 6, U - 6, 4, shade(col, -0.12));
      box(p, x + 4, y + 4, 4, U - 8, U - 8, 2, col);
      // 등받이: 바라보는 반대쪽에 (nc → +col 쪽, nr → +row 쪽)
      if (f.facing === 'nc') box(p, x + U - 12, y + 4, 6, 8, U - 8, 9, shade(col, 0.04));
      else box(p, x + 4, y + U - 12, 6, U - 8, 8, 9, shade(col, 0.04));
      add(scene, p, depthOf(f.col + 0.5, f.row + 0.5) - 20);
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
      box(p, cx - 6, cy - 6, 62, 12, 12, 11, 0xffe2b0);
      add(scene, p, depthOf(f.col + 0.5, f.row + 0.5));
          const [gx, gy] = P(cx, cy, 70);
      glow.fillStyle(0xffd59a, 0.14).fillCircle(gx, gy, 14);
      break;
    }
  }
}

/** 자리 id → 의자 그래픽 (마우스를 올리면 노랗게 다시 그린다) */
export const chairRegistry = new Map<string, (highlight: boolean) => void>();

function renderChair(scene: Phaser.Scene, s: Seat, map: CafeMap) {
  // 소파·안락의자 위 자리는 그 가구가 곧 의자
  if (map.furniture.some((f) => (f.kind === 'sofa' || f.kind === 'armchair' || f.kind === 'daybed' || f.kind === 'beanbag') && s.col >= f.col && s.col < f.col + f.w && s.row >= f.row && s.row < f.row + f.d)) return;
  const x = s.col * U;
  const y = s.row * U;
  const stool = s.zone === 'window';
  const z = lift;
  shadow(x + 8, y + 8, 16, 16, 0.18, 5);
  // 앉는 판·다리는 앉은 사람보다 뒤에, 등받이는 사람 앞쪽(nr/nc)일 때만 앞에 그린다
  const base = depthOf(s.col + 0.5, s.row + 0.5) + z * 2;
  const backInFront = !stool && (s.facing === 'nr' || s.facing === 'nc');
  const seatG = scene.add.graphics().setDepth(base - 5);
  const backG = stool ? null : scene.add.graphics().setDepth(base + (backInFront ? 40 : -4));
  const draw = (hl: boolean) => {
    const leg = hl ? 0xc99a3a : stool ? C.dark : C.woodDark;
    const top = hl ? 0xf6cf6a : stool ? 0xd9774f : C.wood;
    const seatZ = 12;
    const p: Poly[] = [];
    box(p, x + 13, y + 13, 0, 6, 6, seatZ, leg);
    box(p, x + 8, y + 8, seatZ, 16, 16, 3, top);
    seatG.clear();
    fillPolys(seatG, liftPolys(p, z));
    if (backG) {
      const back: Record<Facing, [number, number, number, number]> = {
        pr: [8, 6, 16, 3],
        nr: [8, 23, 16, 3],
        pc: [6, 8, 3, 16],
        nc: [23, 8, 3, 16],
      };
      const [bx, by, bw, bd] = back[s.facing];
      const q: Poly[] = [];
      box(q, x + bx, y + by, seatZ + 3, bw, bd, 14, top);
      backG.clear();
      fillPolys(backG, liftPolys(q, z));
    }
  };
  draw(false);
  chairRegistry.set(s.id, draw);
}

/** 큰 테이블 위 황동 스탠드 (천장 없는 디오라마라 매달린 조명 대신) */
function renderDeskLamp(scene: Phaser.Scene, d: { col: number; row: number }, glow: GlowLayer, floorGlow: GlowLayer, mood = false) {
  const p: Poly[] = [];
  const cx = d.col * U + U / 2;
  const cy = d.row * U + U / 2;
  const z = mood && d.col >= 12 ? 25 : 26;
  if (mood) {
    // 라운지 무드등: 도자기 버섯 모양, 은은하고 넓게 퍼지는 빛
    box(p, cx - 3, cy - 3, z, 6, 6, 7, 0xe8dcc6);
    box(p, cx - 6, cy - 6, z + 7, 12, 12, 5, 0xffe2b0);
    box(p, cx - 4, cy - 4, z + 12, 8, 8, 2, 0xfff0d0);
    add(scene, p, depthOf(d.col + 0.5, d.row + 0.5) + 6);
    const [gx, gy] = P(cx, cy, z + 10);
    glow.fillStyle(0xffb868, 0.35).fillCircle(gx, gy, 60);
    const [fx, fy] = P(cx, cy, 0);
    floorGlow.fillStyle(0xffa850, 0.21).fillEllipse(fx, fy, 220, 110);
    return;
  }
  box(p, cx - 4, cy - 4, z, 8, 8, 1.5, 0x8a6a3a);
  box(p, cx - 0.8, cy - 0.8, z + 1.5, 1.6, 1.6, 14, 0xb8924a);
  box(p, cx - 1, cy - 7, z + 15, 2, 8, 1.6, 0xb8924a);
  box(p, cx - 5, cy - 11, z + 11, 10, 8, 6, 0x3e5a48);
  add(scene, p, depthOf(d.col + 0.5, d.row + 0.5) + 6);
  const [gx, gy] = P(cx, cy - 7, z + 10);
  glow.fillStyle(0xffd59a, 0.14).fillCircle(gx, gy, 10);
  const [fx, fy] = P(cx, cy - 4, 0);
  floorGlow.fillStyle(0xffc27a, 0.11).fillEllipse(fx, fy, 128, 64);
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

/** 따뜻한 분위기: 작은 테이블 램프 + 실내 전체에 은은한 주황빛 */
function renderWarmth(scene: Phaser.Scene, map: CafeMap, glow: GlowLayer, floorGlow: GlowLayer) {
  const lamp = (cx: number, cy: number, z: number) => {
    const p: Poly[] = [];
    box(p, cx - 3, cy - 3, z, 6, 6, 1.5, 0x3a2c26);
    box(p, cx - 0.8, cy - 0.8, z + 1.5, 1.6, 1.6, 7, 0x3a2c26);
    box(p, cx - 4, cy - 4, z + 8.5, 8, 8, 5, 0xffd9a0);
    add(scene, p, depthOf(cx / U, cy / U) + 4);
    const [gx, gy] = P(cx, cy, z + 10);
    glow.fillStyle(0xffc070, 0.16).fillCircle(gx, gy, 9);
    const [fx, fy] = P(cx, cy, z);
    floorGlow.fillStyle(0xffb060, 0.05).fillEllipse(fx, fy, 90, 46);
  };
  // 창가 바: 두 자리마다 하나
  for (const f of map.furniture.filter((f) => f.kind === 'bar')) for (let r = f.row + 2; r < f.row + f.d; r += 4) lamp(0.5 * U + 4, r * U + 16, 29);
  // 2인석 테이블
  for (const f of map.furniture.filter((f) => f.kind === 'round')) lamp(f.col * U + 9, f.row * U + 9, 25);

  // 실내 전체에 은은한 주황빛 (바닥 + 벽 아래쪽)
  const W = map.cols * U;
  const D = map.rows * U;
  const K = 0xff9a4a;
  fillPolys(floorGlow.g, [{ color: K, colors: [K, K, K, K], alpha: [0.06, 0.03, 0.06, 0.09], pts: [P(0, 0), P(W, 0), P(W, D), P(0, D)] }]);
}

/** 칸막이 너머 바닥은 어둠 속으로 사라지게 */
function renderOutsideFade(scene: Phaser.Scene, map: CafeMap) {
  const W = map.cols * U;
  const D = map.rows * U;
  const K = 0x0f0907;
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
    if ((alongX ? c : r) % 7 === 3) {
      // 화분 (드문드문)
      const px = alongX ? x + 8 : x - 6;
      const py = alongX ? y - 8 : y + 8;
      box(p, px, py, H + 3, 16, 16, 10, C.cream);
      box(p, px + 1, py + 1, H + 13, 14, 14, 9, C.green);
      box(p, px + 4, py + 3, H + 22, 8, 8, 6, C.greenDark);
    }
    add(scene, p, depthOf(alongX ? c + 0.5 : map.cols + 0.3, alongX ? map.rows + 0.3 : r + 0.5));
  };
  const [g0, g1] = map.stairsGate.cols;
  for (let c = 0; c < map.cols; c++) if (c < g0 || c > g1) piece(c, 0, true, c === map.cols - 1 || c === g0 - 1);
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
  // 김: 에스프레소 머신 위 (1층 카운터에만)
  const [sx, sy] = P(10 * U + 16, 1 * U + 11, 56);
  if (map.kind === 'cafe') scene.add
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
  for (const [a, b] of map.windows) {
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
        tint: 0xc8d8f0,
        blendMode: 'ADD',
      })
      .setDepth(1e6 - 1);
  }
}

/** 앞쪽 칸막이에 난 계단: 1층은 위로 오르고, 2층은 바닥에 뚫린 계단통으로 내려간다. 멀어질수록 어둠 속으로 */
function renderStairs(scene: Phaser.Scene, map: CafeMap) {
  const [c0, c1] = map.stairsGate.cols;
  const x0 = c0 * U;
  const x1 = (c1 + 1) * U;
  const y0 = map.rows * U;
  const N = 4;
  const deck = 0xc89a68;
  const rail = 0x3a2c26;
  const railTop = 0x6e4a30;
  if (map.stairsGate.up) {
    for (let k = 0; k < N; k++) {
      const p: Poly[] = [];
      const y = y0 + k * U;
      const h = 12 * (k + 1);
      const dark = -0.16 * k;
      box(p, x0, y, 0, x1 - x0, U, h - 3, shade(0x6e4a30, dark), { right: true });
      box(p, x0, y, h - 3, x1 - x0, U, 3, shade(deck, dark), { right: true });
      add(scene, p, depthOf(c1 + 0.5, map.rows + k + 0.5));
    }
  } else {
    // 계단통: 바닥 아래로 계단이 내려간다 (한 장으로 그려서 깊이 정렬 문제가 없게)
    const p: Poly[] = [];
    const D = N * 12;
    // 왼쪽 벽 (구멍 안쪽, +x 를 보는 면)
    p.push({ color: 0x2a1d16, colors: [0x3a281e, 0x3a281e, 0x0f0907, 0x0f0907], pts: [P(x0, y0, 0), P(x0, y0 + N * U, 0), P(x0, y0 + N * U, -D), P(x0, y0, -D)] });
    for (let k = 0; k < N; k++) {
      const y = y0 + k * U;
      const ztop = -12 * k;
      const zbot = -12 * (k + 1);
      const dark = -0.18 * (k + 1);
      // 챌판 (+y 를 보는 세로면)
      p.push({ color: shade(0x5a3c28, dark), pts: [P(x0, y, ztop), P(x1, y, ztop), P(x1, y, zbot), P(x0, y, zbot)] });
      // 디딤판
      p.push({ color: shade(deck, dark), pts: [P(x0, y, zbot), P(x1, y, zbot), P(x1, y + U, zbot), P(x0, y + U, zbot)] });
      p.push({ color: shade(deck, dark + 0.1), pts: [P(x0, y, zbot), P(x1, y, zbot), P(x1, y + 1.5, zbot), P(x0, y + 1.5, zbot)] });
    }
    // 바닥 구멍 테두리
    p.push({ color: 0x8a6244, pts: [P(x0 - 2, y0 - 2), P(x1 + 2, y0 - 2), P(x1 + 2, y0), P(x0 - 2, y0)] });
    add(scene, p, -1e7 + 7);
    // 계단통 오른쪽·앞쪽 바닥이 아래로 내려간 계단을 가린다
    if (pendingPostFloor) add(scene, pendingPostFloor, -1e7 + 8);
    pendingPostFloor = null;
  }
  // 양쪽 난간: 기둥 꼭대기를 정확히 잇는다 (계단 밖으로 튀어나오지 않게)
  const q: Poly[] = [];
  const postZ = (k: number) => (map.stairsGate.up ? 12 * (k + 1) : 0);
  const postY = (k: number) => y0 + k * U + U / 2 - 1.5;
  for (const x of [x0 + 1, x1 - 4]) {
    for (let k = 0; k < N; k++) box(q, x, postY(k), postZ(k), 3, 3, 22, rail);
    const ya = postY(0);
    const yb = postY(N - 1) + 3;
    const za = postZ(0) + 22;
    const zb = postZ(N - 1) + 22;
    q.push({ color: railTop, pts: [P(x, ya, za), P(x, yb, zb), P(x, yb, zb + 2.5), P(x, ya, za + 2.5)] });
    q.push({ color: shade(railTop, 0.12), pts: [P(x, ya, za + 2.5), P(x, yb, zb + 2.5), P(x + 3, yb, zb + 2.5), P(x + 3, ya, za + 2.5)] });
  }
  add(scene, q, depthOf(c1 + 1, map.rows + N));
}

/** 왼쪽 벽 앞쪽 끝의 문 (y = 11.7U ~ 13.1U) */
function renderDoor(p: Poly[], glow: GlowLayer, y0: number, y1: number) {
  const H = 112;
  // 문틀
  p.push(onWallL(y0 - 5, y1 + 5, 0, H + 6, 0x4a3122, 0.3));
  // 문짝 (두 면 패널)
  p.push(onWallL(y0, y1, 0, H, 0x7a5038, 0.6));
  p.push(onWallL(y0 + 4, y1 - 4, 8, 50, shade(0x7a5038, -0.12), 0.7));
  // 문 위쪽 작은 유리창: 옆 방의 따뜻한 불빛
  p.push(onWallL(y0 + 6, y1 - 6, 62, 100, 0x3a2418, 0.7));
  const L = 0xffc27a;
  p.push({ color: L, colors: [0xffd8a0, 0xffd8a0, 0xe89a5a, 0xe89a5a], pts: [P(0.8, y0 + 8, 64), P(0.8, y1 - 8, 64), P(0.8, y1 - 8, 98), P(0.8, y0 + 8, 98)] });
  p.push(onWallL((y0 + y1) / 2 - 1, (y0 + y1) / 2 + 1, 64, 98, 0x3a2418, 0.9));
  // 손잡이
  p.push(...boxPolys(0, y1 - 10, 52, 3, 4, 3, 0xd9a95b));
  // 문패
  p.push(onWallL(y0 + 10, y1 - 10, 104, 110, 0xd9a95b, 0.9));
  // 문 아래로 새어나오는 빛 + 문 앞 매트
  fillPolys(glow.g, [
    { color: L, colors: [L, L, L, L], alpha: [0.22, 0.22, 0, 0], pts: [P(0, y0, 0), P(0, y1, 0), P(26, y1 + 6, 0), P(26, y0 - 6, 0)] },
  ]);
  p.push({ color: 0x5a3c4a, pts: [P(4, y0 + 2), P(4, y1 - 2), P(22, y1 - 2), P(22, y0 + 2)] });
  p.push({ color: 0x6e4b5c, pts: [P(7, y0 + 5), P(7, y1 - 5), P(19, y1 - 5), P(19, y0 + 5)] });
}

/** 벽시계: 실제 시각에 맞춰 바늘이 움직인다 (오른쪽 벽 y = 0 평면) */
function createWallClock(scene: Phaser.Scene, cx: number, cz: number) {
  const face: Poly[] = [];
  const R = 14;
  // 테두리와 판 (원을 다각형으로)
  const ring = (r: number, yo: number) => Array.from({ length: 24 }, (_, i) => {
    const a = (i / 24) * Math.PI * 2;
    return P(cx + Math.cos(a) * r, yo, cz + Math.sin(a) * r);
  });
  face.push({ color: C.woodDark, pts: ring(R + 2.5, 0.4) });
  face.push({ color: C.cream, pts: ring(R, 0.6) });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const r0 = i % 3 === 0 ? R - 4 : R - 2.5;
    const [x1, z1] = [cx + Math.sin(a) * r0, cz + Math.cos(a) * r0];
    const [x2, z2] = [cx + Math.sin(a) * (R - 1), cz + Math.cos(a) * (R - 1)];
    face.push({ color: C.dark, pts: [P(x1 - 0.5, 0.7, z1), P(x2 - 0.5, 0.7, z2), P(x2 + 0.5, 0.7, z2), P(x1 + 0.5, 0.7, z1)] });
  }
  add(scene, face, -1e7 + 1);

  const hands = scene.add.graphics().setDepth(-1e7 + 2);
  const hand = (angle: number, len: number, w: number, color: number) => {
    const sx = Math.sin(angle);
    const sz = Math.cos(angle);
    const nx = sz * w;
    const nz = -sx * w;
    fillPolys(hands, [{ color, pts: [P(cx - nx, 0.9, cz - nz), P(cx + nx, 0.9, cz + nz), P(cx + sx * len + nx * 0.3, 0.9, cz + sz * len + nz * 0.3), P(cx + sx * len - nx * 0.3, 0.9, cz + sz * len - nz * 0.3)] }]);
  };
  let last = -1;
  const tick = () => {
    const d = new Date();
    const sec = d.getSeconds();
    if (sec === last) return;
    last = sec;
    const m = d.getMinutes() + sec / 60;
    const h = (d.getHours() % 12) + m / 60;
    hands.clear();
    hand((h / 12) * Math.PI * 2, R * 0.5, 1.3, C.dark);
    hand((m / 60) * Math.PI * 2, R * 0.78, 0.9, C.dark);
    hand((sec / 60) * Math.PI * 2, R * 0.85, 0.35, 0xd8433a);
  };
  tick();
  scene.events.on(Phaser.Scenes.Events.UPDATE, tick);
  const off = () => scene.events.off(Phaser.Scenes.Events.UPDATE, tick);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, off);
  scene.events.once(Phaser.Scenes.Events.DESTROY, off);
}

/** 책상 높이 (자리 앞 책상 칸의 가구로 판단) */
function deskTop(map: CafeMap, col: number, row: number): number {
  const f = map.furniture.find((f) => col >= f.col && col < f.col + f.w && row >= f.row && row < f.row + f.d);
  switch (f?.kind) {
    case 'bar':
      return 29;
    case 'round':
      return 25;
    case 'coffeeTable':
      return 15;
    default:
      return 26;
  }
}

/** 앉으면 책상에 생기는 소품: 노트북, 커피 */
export function seatItemPolys(
  map: CafeMap,
  seat: { col: number; row: number; facing: keyof typeof FACING_DELTA },
  working: boolean,
): { polys: Poly[]; depthCol: number; depthRow: number; depthBias: number } {
  const [dc, dr] = FACING_DELTA[seat.facing];
  const col = seat.col + dc;
  const row = seat.row + dr;
  const x = col * U;
  const y = row * U;
  const z = deskTop(map, col, row);
  const lid = 0xb8bcc8;
  const screen = working ? 0xcfe6ff : 0x4a5468;
  const p: Poly[] = [];
  const floorZ = map.heights[row]?.[col] ?? 0;
  // 책상 칸 안에서 "자리 쪽 가장자리"에 놓는다
  type L = { lap: [number, number, number, number]; lidBox: [number, number, number, number]; scr?: Pt[]; cup: [number, number]; pods: [number, number] };
  const lay: Record<string, L> = {
    pr: { lap: [9, 2, 14, 10], lidBox: [9, 11, 14, 1], cup: [25, 4], pods: [3, 5] },
    // 같은 테이블을 두 사람이 쓸 수 있게 nr 은 왼쪽 절반, nc 는 위쪽 절반에 놓는다
    nr: { lap: [0, 20, 14, 10], lidBox: [0, 19, 14, 1], scr: [P(x + 1, y + 20.1, z + 2.2), P(x + 13, y + 20.1, z + 2.2), P(x + 13, y + 20.1, z + 10), P(x + 1, y + 20.1, z + 10)], cup: [17, 24], pods: [-3, 22] },
    nc: { lap: [20, 0, 10, 14], lidBox: [19, 0, 1, 14], scr: [P(x + 20.1, y + 1, z + 2.2), P(x + 20.1, y + 13, z + 2.2), P(x + 20.1, y + 13, z + 10), P(x + 20.1, y + 1, z + 10)], cup: [24, 17], pods: [22, -3] },
    pc: { lap: [2, 9, 10, 14], lidBox: [11, 9, 1, 14], cup: [4, 25], pods: [5, 4] },
  };
  let l = lay[seat.facing]!;
  // 창가 바는 상판이 칸보다 좁아서(26) 자리 쪽으로 붙이면 소품이 상판 밖으로 나간다 → 안쪽으로 당긴다
  const host = map.furniture.find((f) => col >= f.col && col < f.col + f.w && row >= f.row && row < f.row + f.d);
  if (host?.kind === 'bar' && seat.facing === 'nc') {
    const k = -6;
    l = {
      lap: [l.lap[0] + k, l.lap[1], l.lap[2], l.lap[3]],
      lidBox: [l.lidBox[0] + k, l.lidBox[1], l.lidBox[2], l.lidBox[3]],
      scr: l.scr?.map((_q, i) => P(x + 20.1 + k, y + (i === 0 || i === 3 ? 1 : 13), z + (i < 2 ? 2.2 : 10))),
      cup: [l.cup[0] + k, l.cup[1]],
      pods: [l.pods[0] + k, l.pods[1]],
    };
  }
  // 노트북
  p.push(...boxPolys(x + l.lap[0], y + l.lap[1], z, l.lap[2], l.lap[3], 1.2, lid));
  p.push(...boxPolys(x + l.lidBox[0], y + l.lidBox[1], z + 1.2, l.lidBox[2], l.lidBox[3], 10, lid));
  if (l.scr) p.push({ color: screen, pts: l.scr });
  // 커피 (테이크아웃 컵 + 슬리브 + 뚜껑)
  const [cx, cy] = l.cup;
  p.push(...boxPolys(x + cx, y + cy, z, 4.5, 4.5, 7, 0xf4efe6));
  p.push(...boxPolys(x + cx - 0.2, y + cy - 0.2, z + 2, 4.9, 4.9, 2.5, 0xa8744a));
  p.push(...boxPolys(x + cx - 0.3, y + cy - 0.3, z + 7, 5.1, 5.1, 1, 0x3a2c26));
  return { polys: liftPolys(p, floorZ), depthCol: col + 0.5, depthRow: row + 0.5, depthBias: floorZ * 2 };
}

/**
 * 벽걸이 어항: 받침 선반 → 뒷판 → 모래 → 바위 → 수초 → 물(반투명) → 유리 테두리 → 뚜껑 + 조명.
 * 뒤에서 앞으로 그려야 겹침이 맞는다. x0~x1 은 오른쪽 뒷벽(y=0) 위 가로 범위.
 */
function renderAquarium(p: Poly[], glow: GlowLayer, x0: number, x1: number) {
  const D = 16; // 벽에서 앞으로 나온 깊이
  const z0 = 62;
  const z1 = 104;
  const w = x1 - x0;
  // 받침 선반과 까치발
  box(p, x0 - 4, 0, z0 - 5, w + 8, D + 3, 5, C.woodDark);
  for (const bx of [x0 + 6, x1 - 9]) box(p, bx, 0, z0 - 15, 3, 9, 10, shade(C.woodDark, -0.15), { top: false });
  // 뒷판: 물속 깊은 색 (위가 밝게)
  p.push({ color: 0x2f7480, colors: [0x24525c, 0x24525c, 0x4a9aa3, 0x4a9aa3], pts: [P(x0, 0.5, z0), P(x1, 0.5, z0), P(x1, 0.5, z1), P(x0, 0.5, z1)] });
  // 모래
  box(p, x0, 0.5, z0, w, D - 1, 4, 0xd8c49a);
  // 바위: 뒤 → 앞
  const rocks: [number, number, number, number, number, number][] = [
    [0.12, 2, 10, 7, 9, 0x6f7178],
    [0.2, 5, 7, 6, 5, 0x8a8c93],
    [0.62, 1.5, 14, 8, 12, 0x5f6168],
    [0.72, 6, 8, 6, 6, 0x7d7f86],
    [0.44, 8, 6, 5, 4, 0x9a9ca2],
  ];
  // 수초: 마디를 조금씩 비틀어 흔들리는 느낌 (뒤에 있는 것부터)
  const weeds: [number, number, number, number][] = [
    [0.08, 3, 30, 0x2f7a4a],
    [0.3, 2, 36, 0x3f8f5a],
    [0.36, 6, 24, 0x2a6b42],
    [0.52, 3, 32, 0x4f9e66],
    [0.86, 4, 28, 0x3f8f5a],
    [0.92, 8, 18, 0x2f7a4a],
  ];
  type Item = { y: number; draw: () => void };
  const items: Item[] = [
    ...rocks.map(([fx, y, rw, rd, rh, c]) => ({ y, draw: () => box(p, x0 + fx * w, y, z0 + 4, rw, rd, rh, c) })),
    ...weeds.map(([fx, y, h, c]) => ({
      y,
      draw: () => {
        const seg = 6;
        for (let i = 0, z = z0 + 4; z < z0 + 4 + h; i++, z += seg) {
          const sway = Math.sin(i * 1.3 + fx * 9) * 1.6;
          box(p, x0 + fx * w + sway, y, z, 2.2, 2.2, Math.min(seg, z0 + 4 + h - z), shade(c, i * 0.04));
        }
        // 잎 몇 장
        box(p, x0 + fx * w - 2, y, z0 + 4 + h * 0.45, 2.5, 1.5, 4, shade(c, 0.1));
        box(p, x0 + fx * w + 2.2, y, z0 + 4 + h * 0.7, 2.5, 1.5, 4, shade(c, 0.12));
      },
    })),
  ];
  items.sort((a, b) => a.y - b.y).forEach((it) => it.draw());
  // 물: 반투명 (앞면·옆면·윗면). 옆면도 유리라 속이 비쳐 보인다
  for (const q of boxPolys(x0, 0.5, z0, w, D - 1, z1 - z0 - 6, 0x8fd6e6)) p.push({ ...q, alpha: 0.2 });
  // 수면 반짝임
  p.push({ color: 0xd8f4ff, alpha: 0.35, pts: [P(x0 + 4, 1, z1 - 6), P(x1 - 4, 1, z1 - 6), P(x1 - 4, D - 2, z1 - 6), P(x0 + 4, D - 2, z1 - 6)] });
  // 유리 모서리: 얇은 테두리만 (앞 세로 두 개, 아래 앞쪽, 오른쪽 아래)
  const rim = 0x2a3034;
  box(p, x0 - 0.6, D - 1.2, z0, 1.2, 1.2, z1 - z0, rim, { top: false });
  box(p, x1 - 0.6, D - 1.2, z0, 1.2, 1.2, z1 - z0, rim, { top: false });
  box(p, x0 - 0.6, D - 1.2, z0, w + 1.2, 1.2, 1.4, rim);
  box(p, x1 - 0.6, 0, z0, 1.2, D, 1.4, rim);
  // 뚜껑 (얇게) + 조명
  box(p, x0 - 1, 0, z1, w + 2, D, 2, 0x3a4045);
  const [gx, gy] = P((x0 + x1) / 2, D / 2, z1 - 10);
  glow.fillStyle(0x9fe0ff, 0.12).fillEllipse(gx, gy, w * 1.1, 40);
}

/** 카페 전체를 그린다. 빛 번짐 레이어는 맨 위에 더하기 합성으로 얹는다. */
/** 개발 중 성능 측정: 단계별 소요 시간 (window.__doitPerf) */
const perf: Record<string, number> = {};
const lap = (() => {
  let t = performance.now();
  return (name?: string) => {
    const n = performance.now();
    if (name) perf[name] = +(n - t).toFixed(1);
    t = n;
  };
})();

export function renderCafe(scene: Phaser.Scene, map: CafeMap) {
  lap();
  chairRegistry.clear();
  // 공중의 작은 빛(전구, 화면)은 맨 위, 바닥에 고이는 빛은 가구 아래
  const glow = new GlowLayer(scene, 1e6);
  const floorGlow = new GlowLayer(scene, -1e7 + 5);
  shadowLayer = markStatic(scene.add.graphics().setDepth(-1e7 + 4));
  renderShell(scene, map, floorGlow);
  lap('shell(+창·네온·시계)');
  renderRugs(scene, map);
  renderWarmth(scene, map, glow, floorGlow);
  renderOutsideFade(scene, map);
  renderPartition(scene, map);
  renderAmbience(scene, map);
  for (const f of map.furniture) renderFurniture(scene, f, glow, map.heights[f.row]?.[f.col] ?? 0);
  for (const s of map.seats) {
    lift = map.heights[s.row]?.[s.col] ?? 0;
    renderChair(scene, s, map);
  }
  lift = 0;
  for (const d of map.deskLamps) renderDeskLamp(scene, d, glow, floorGlow, map.kind === 'lounge');
  if (map.kind === 'lounge') {
    // 2층은 더 어둡게: 모든 것 위에 밤 그늘을 한 겹 (무드등 빛은 그 위에 더해진다)
    const W = (map.cols + 12) * U;
    const night = scene.add.graphics().setDepth(9e5);
    night.fillStyle(0x0a0604, 0.42).fillRect(-W, -2000, W * 2, 4000);
  }
  renderStairs(scene, map);
  // 정적인 것들은 전부 텍스처로 구워서 매 프레임 비용을 없앤다
  lap('가구·소품');
  bakeStatic(scene, `floor${map.floor}`);
  lap('굽기');
  if (import.meta.env.DEV) (window as unknown as { __doitPerf?: object }).__doitPerf = { ...perf };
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
