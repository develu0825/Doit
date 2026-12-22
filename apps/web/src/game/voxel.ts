/** 엔진 독립 복셀 기하 (Phaser 없이도 동작: React 미리보기, 테스트) */

export function shade(color: number, amount: number): number {
  const f = (v: number) => Math.min(255, Math.max(0, Math.round(amount >= 0 ? v + (255 - v) * amount : v * (1 + amount))));
  return (f((color >> 16) & 255) << 16) | (f((color >> 8) & 255) << 8) | f(color & 255);
}

export interface BoxFaces {
  top?: boolean;
  left?: boolean;
  right?: boolean;
}

export type Pt = [number, number];
export interface Poly {
  pts: Pt[];
  color: number;
}

const projPt = (x: number, y: number, z: number): Pt => [x - y, (x + y) / 2 - z];

/** 상자의 보이는 면을 폴리곤으로 만든다 (엔진 독립: Phaser와 canvas 둘 다에서 그린다). */
export function boxPolys(x: number, y: number, z: number, w: number, d: number, h: number, color: number, faces: BoxFaces = {}): Poly[] {
  const { top = true, left = true, right = true } = faces;
  const out: Poly[] = [];
  if (left) out.push({ color, pts: [projPt(x, y + d, z), projPt(x + w, y + d, z), projPt(x + w, y + d, z + h), projPt(x, y + d, z + h)] });
  if (right) out.push({ color: shade(color, -0.28), pts: [projPt(x + w, y, z), projPt(x + w, y + d, z), projPt(x + w, y + d, z + h), projPt(x + w, y, z + h)] });
  if (top) out.push({ color: shade(color, 0.18), pts: [projPt(x, y, z + h), projPt(x + w, y, z + h), projPt(x + w, y + d, z + h), projPt(x, y + d, z + h)] });
  return out;
}

