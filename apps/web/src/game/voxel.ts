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
  /** 꼭짓점별 색 (부드러운 음영). pts 와 같은 길이 */
  colors?: number[];
  /** 투명도. 배열이면 꼭짓점별 */
  alpha?: number | number[];
}

const projPt = (x: number, y: number, z: number): Pt => [x - y, (x + y) / 2 - z];

/** 상자의 보이는 면을 폴리곤으로 만든다 (엔진 독립: Phaser와 canvas 둘 다에서 그린다). */
export function boxPolys(x: number, y: number, z: number, w: number, d: number, h: number, color: number, faces: BoxFaces = {}): Poly[] {
  const { top = true, left = true, right = true } = faces;
  const out: Poly[] = [];
  // 옆면은 아래쪽을 살짝 어둡게 (바닥 쪽 그늘)
  const lo = shade(color, -0.1);
  const rc = shade(color, -0.2);
  const rlo = shade(color, -0.28);
  const grad = h >= 6;
  if (left)
    out.push({
      color,
      pts: [projPt(x, y + d, z), projPt(x + w, y + d, z), projPt(x + w, y + d, z + h), projPt(x, y + d, z + h)],
      colors: grad ? [lo, lo, color, color] : undefined,
    });
  if (right)
    out.push({
      color: rc,
      pts: [projPt(x + w, y, z), projPt(x + w, y + d, z), projPt(x + w, y + d, z + h), projPt(x + w, y, z + h)],
      colors: grad ? [rlo, rlo, rc, rc] : undefined,
    });
  if (top) {
    const tc = shade(color, 0.12);
    out.push({ color: tc, pts: [projPt(x, y, z + h), projPt(x + w, y, z + h), projPt(x + w, y + d, z + h), projPt(x, y + d, z + h)] });
    // 앞쪽 모서리 하이라이트 (모양이 또렷해 보이게)
    if (w >= 4 && d >= 4 && h >= 2) {
      const hl = shade(color, 0.26);
      const e = 0.9;
      if (left) out.push({ color: hl, pts: [projPt(x, y + d - e, z + h), projPt(x + w, y + d - e, z + h), projPt(x + w, y + d, z + h), projPt(x, y + d, z + h)] });
      if (right) out.push({ color: hl, pts: [projPt(x + w - e, y, z + h), projPt(x + w, y, z + h), projPt(x + w, y + d, z + h), projPt(x + w - e, y + d, z + h)] });
    }
  }
  return out;
}


/**
 * 바닥 위 부드러운 그림자: 가운데는 진하고 가장자리로 갈수록 투명해진다.
 * (x, y, w, d) 는 물체 바닥면, spread 만큼 퍼진다.
 */
export function softShadow(x: number, y: number, w: number, d: number, strength = 0.28, spread = 6): Poly[] {
  const P = (px: number, py: number): Pt => projPt(px, py, 0);
  const a = strength;
  const x0 = x - spread;
  const y0 = y - spread;
  const x1 = x + w + spread;
  const y1 = y + d + spread;
  const S = 0x000000;
  const quad = (pts: Pt[], al: number[]): Poly => ({ pts, color: S, colors: [S, S, S, S], alpha: al });
  return [
    quad([P(x, y), P(x + w, y), P(x + w, y + d), P(x, y + d)], [a, a, a, a]),
    quad([P(x0, y0), P(x1, y0), P(x + w, y), P(x, y)], [0, 0, a, a]),
    quad([P(x, y + d), P(x + w, y + d), P(x1, y1), P(x0, y1)], [a, a, 0, 0]),
    quad([P(x0, y0), P(x, y), P(x, y + d), P(x0, y1)], [0, a, a, 0]),
    quad([P(x + w, y), P(x1, y0), P(x1, y1), P(x + w, y + d)], [a, 0, 0, a]),
  ];
}
