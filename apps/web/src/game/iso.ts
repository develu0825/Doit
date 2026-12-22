import Phaser from 'phaser';
import { shade, type BoxFaces, type Poly } from './voxel';
import { trackBounds } from './bake';

export * from './voxel';

export const TILE_W = 64;
export const TILE_H = 32;
/** 1타일 = 32 월드 유닛. 월드 좌표 (x, y, z) → 화면: sx = x - y, sy = (x + y) / 2 - z */
export const UNIT = 32;

/** 타일 좌표(col,row) → 화면 좌표. 원점은 맵의 맨 위 꼭짓점. */
export function tileToScreen(col: number, row: number): { x: number; y: number } {
  return {
    x: (col - row) * (TILE_W / 2),
    y: (col + row) * (TILE_H / 2),
  };
}

/** 화면 좌표 → 타일 좌표(실수). */
export function screenToTile(x: number, y: number): { col: number; row: number } {
  return {
    col: (x / (TILE_W / 2) + y / (TILE_H / 2)) / 2,
    row: (y / (TILE_H / 2) - x / (TILE_W / 2)) / 2,
  };
}

/** 월드 유닛 좌표 → 화면 좌표 */
export function project(x: number, y: number, z = 0): Phaser.Math.Vector2 {
  return new Phaser.Math.Vector2(x - y, (x + y) / 2 - z);
}

/** 정렬 깊이: 바닥 기준 앞쪽일수록 크다. 타일 좌표 기준. */
export function depthOf(col: number, row: number): number {
  return (col + row) * 100;
}


export function fillPolys(g: Phaser.GameObjects.Graphics, polys: Poly[], ox = 0, oy = 0) {
  for (const p of polys) {
    const pts = p.pts;
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (const [x, y] of pts) {
      if (x < x0) x0 = x;
      if (y < y0) y0 = y;
      if (x > x1) x1 = x;
      if (y > y1) y1 = y;
    }
    trackBounds(g, x0 + ox, y0 + oy, x1 + ox, y1 + oy);
    if (p.colors || Array.isArray(p.alpha)) {
      // 꼭짓점별 색/투명도: 삼각형으로 나눠서 그라디언트로 칠한다 (WebGL)
      const cs = p.colors ?? pts.map(() => p.color);
      const as = Array.isArray(p.alpha) ? p.alpha : pts.map(() => (p.alpha as number | undefined) ?? 1);
      for (let k = 1; k < pts.length - 1; k++) {
        const [a, b, c] = [0, k, k + 1];
        g.fillGradientStyle(cs[a]!, cs[b]!, cs[c]!, cs[c]!, as[a]!, as[b]!, as[c]!, as[c]!);
        g.fillTriangle(pts[a]![0] + ox, pts[a]![1] + oy, pts[b]![0] + ox, pts[b]![1] + oy, pts[c]![0] + ox, pts[c]![1] + oy);
      }
      continue;
    }
    // 볼록 다각형이라 삼각형 부채꼴로 바로 그린다 (fillPath 는 매 프레임 earcut 분할을 해서 느림)
    g.fillStyle(p.color, (p.alpha as number | undefined) ?? 1);
    for (let k = 1; k < pts.length - 1; k++) {
      g.fillTriangle(pts[0]![0] + ox, pts[0]![1] + oy, pts[k]![0] + ox, pts[k]![1] + oy, pts[k + 1]![0] + ox, pts[k + 1]![1] + oy);
    }
  }
}


/**
 * 월드 유닛 상자를 3톤(윗면 밝게, 왼쪽 기본, 오른쪽 어둡게)으로 그린다.
 * (x, y, z)는 상자의 뒤쪽 아래 꼭짓점, w/d/h 는 x/y/z 방향 크기. 좌표는 그래픽스 원점 기준.
 */
export function drawBox(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  h: number,
  color: number,
  faces: BoxFaces = {},
  outline?: number,
) {
  const { top = true, left = true, right = true } = faces;
  const P = project;
  if (left) {
    const pts = [P(x, y + d, z), P(x + w, y + d, z), P(x + w, y + d, z + h), P(x, y + d, z + h)];
    g.fillStyle(color).fillPoints(pts, true);
    if (outline !== undefined) g.lineStyle(1, outline, 0.35).strokePoints(pts, true);
  }
  if (right) {
    const pts = [P(x + w, y, z), P(x + w, y + d, z), P(x + w, y + d, z + h), P(x + w, y, z + h)];
    g.fillStyle(shade(color, -0.28)).fillPoints(pts, true);
    if (outline !== undefined) g.lineStyle(1, outline, 0.35).strokePoints(pts, true);
  }
  if (top) {
    const pts = [P(x, y, z + h), P(x + w, y, z + h), P(x + w, y + d, z + h), P(x, y + d, z + h)];
    g.fillStyle(shade(color, 0.18)).fillPoints(pts, true);
    if (outline !== undefined) g.lineStyle(1, outline, 0.35).strokePoints(pts, true);
  }
}

/** 바닥 마름모 하나 (타일 좌표 기준) */
export function drawTile(g: Phaser.GameObjects.Graphics, col: number, row: number, color: number, inset = 0) {
  const a = UNIT * inset;
  const P = (x: number, y: number) => project(col * UNIT + x, row * UNIT + y);
  g.fillStyle(color).fillPoints([P(a, a), P(UNIT - a, a), P(UNIT - a, UNIT - a), P(a, UNIT - a)], true);
}
