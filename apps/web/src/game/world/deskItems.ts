/**
 * 앉으면 책상에 생기는 소품: 노트북 7종, 음료 7종.
 * Phaser 없이 폴리곤만 만든다 (게임 화면과 React 미리보기가 같이 쓴다).
 */
import type { DrinkId, LaptopId } from '@doit/shared';
import { boxPolys, shade, type Poly, type Pt } from '../voxel';
import type { Facing } from './types';

const P = (x: number, y: number, z = 0): Pt => [x - y, (x + y) / 2 - z];

/** 책상 칸 안 배치 (칸 왼쪽 위 모서리 기준). lap: 본체 [x, y, 가로, 세로], lid: 화면 덮개, cup: 음료 자리 */
export interface DeskLayout {
  lap: [number, number, number, number];
  lid: [number, number, number, number];
  cup: [number, number];
}

/** 자리 쪽 가장자리에 놓는다. nr 은 왼쪽 절반, nc 는 위쪽 절반 (같은 테이블을 두 사람이 쓸 수 있게) */
export const DESK_LAYOUT: Record<Facing, DeskLayout> = {
  pr: { lap: [9, 2, 14, 10], lid: [9, 11, 14, 1], cup: [25, 4] },
  nr: { lap: [0, 20, 14, 10], lid: [0, 19, 14, 1], cup: [17, 24] },
  nc: { lap: [20, 0, 10, 14], lid: [19, 0, 1, 14], cup: [24, 17] },
  pc: { lap: [2, 9, 10, 14], lid: [11, 9, 1, 14], cup: [4, 25] },
};

/** 배치를 x 쪽으로 k 만큼 민다 (창가 바처럼 상판이 좁은 곳) */
export function shiftLayout(l: DeskLayout, k: number): DeskLayout {
  return {
    lap: [l.lap[0] + k, l.lap[1], l.lap[2], l.lap[3]],
    lid: [l.lid[0] + k, l.lid[1], l.lid[2], l.lid[3]],
    cup: [l.cup[0] + k, l.cup[1]],
  };
}

interface LaptopLook {
  body: number;
  lid: number;
  keys: number;
  /** 본체 두께 */
  baseH: number;
  /** 화면 덮개 뒷면 장식 */
  logo: (face: FaceFn, w: number, h: number) => Poly[];
  /** 키보드 가운데 빨간 포인트 */
  trackpoint?: boolean;
  /** 키보드 무지개 불빛 + 옆면 불빛 줄 */
  rgb?: boolean;
  /** 덮개 아래 경첩 줄 (투인원) */
  hinge?: number;
}

/** 덮개의 보이는 면 위 사각형: a 는 덮개 가로 방향(0~w), h 는 높이(0~덮개 높이) */
type FaceFn = (a0: number, a1: number, h0: number, h1: number, color: number, alpha?: number) => Poly;

const dot = (face: FaceFn, w: number, h: number, size: number, color: number, alpha?: number) =>
  face(w / 2 - size / 2, w / 2 + size / 2, h * 0.55 - size / 2, h * 0.55 + size / 2, color, alpha);

const LAPTOP_LOOK: Record<LaptopId, LaptopLook> = {
  // 은색 알루미늄 + 은은하게 빛나는 로고
  silver: {
    body: 0xc3c7cf,
    lid: 0xc9cdd5,
    keys: 0x3a3d44,
    baseH: 1.2,
    logo: (f, w, h) => [dot(f, w, h, 3.4, 0xffffff, 0.35), dot(f, w, h, 2, 0xfdfeff)],
  },
  spacegray: {
    body: 0x6d7079,
    lid: 0x72757e,
    keys: 0x26272c,
    baseH: 1.2,
    logo: (f, w, h) => [dot(f, w, h, 2, 0xc9ccd3)],
  },
  // 무광 검정 + 빨간 점
  blackred: {
    body: 0x2a2a2e,
    lid: 0x2e2e33,
    keys: 0x161618,
    baseH: 1.4,
    trackpoint: true,
    logo: (f, w, h) => [f(1.2, 4.2, 1.2, 1.8, 0x6c6c73), f(w - 2.4, w - 1.2, 1.2, 2.4, 0xe0352d)],
  },
  // 어두운 청회색, 얇게
  graphite: {
    body: 0x434c5c,
    lid: 0x465063,
    keys: 0x232831,
    baseH: 0.9,
    logo: (f, w, h) => [f(w / 2 - 2.5, w / 2 + 2.5, h * 0.5, h * 0.5 + 0.7, 0xa6b2c6)],
  },
  white2in1: {
    body: 0xeceef0,
    lid: 0xf2f3f5,
    keys: 0xc9cdd3,
    baseH: 1.2,
    hinge: 0x9aa0a9,
    logo: (f, w, h) => [dot(f, w, h, 1.6, 0xaab0b9)],
  },
  // 두꺼운 검정 + 키보드 불빛
  gaming: {
    body: 0x1d1d23,
    lid: 0x212129,
    keys: 0x0e0e12,
    baseH: 2.2,
    rgb: true,
    logo: (f, w, h) => [dot(f, w, h, 3.2, 0x3de0ff, 0.3), dot(f, w, h, 1.8, 0x3de0ff), f(0.6, w - 0.6, 0.6, 1.1, 0xff3d8b)],
  },
  mint: {
    body: 0xa6dcc6,
    lid: 0xaee2cd,
    keys: 0x5f8f7e,
    baseH: 1.2,
    logo: (f, w, h) => [dot(f, w, h, 2, 0xffffff, 0.9)],
  },
};

const RGB = [0xff3d8b, 0xffb43d, 0x5dff7a, 0x3dd6ff, 0x9a5dff];
const LID_H = 10;

/** 노트북. (x, y) 는 책상 칸 모서리, z 는 책상 높이 */
export function laptopPolys(kind: LaptopId, x: number, y: number, z: number, l: DeskLayout, facing: Facing, working: boolean): Poly[] {
  const look = LAPTOP_LOOK[kind] ?? LAPTOP_LOOK.silver;
  const out: Poly[] = [];
  const [lx, ly, lw, ld] = l.lap;
  const bx = x + lx;
  const by = y + ly;
  const top = z + look.baseH;
  out.push(...boxPolys(bx, by, z, lw, ld, look.baseH, look.body));

  // 본체 윗면 좌표: u 는 경첩에서 자리 쪽으로, v 는 경첩과 나란히
  const alongX = facing === 'pr' || facing === 'nr';
  const A = alongX ? lw : ld;
  const D = alongX ? ld : lw;
  const at = (u: number, v: number): Pt => {
    switch (facing) {
      case 'pr':
        return P(bx + v, by + ld - u, top);
      case 'nr':
        return P(bx + v, by + u, top);
      case 'pc':
        return P(bx + lw - u, by + v, top);
      default:
        return P(bx + u, by + v, top);
    }
  };
  const rect = (u0: number, u1: number, v0: number, v1: number, color: number, alpha?: number): Poly => ({
    color,
    alpha,
    pts: [at(u0, v0), at(u0, v1), at(u1, v1), at(u1, v0)],
  });
  // 키보드 + 터치패드
  const k0 = 1;
  const k1 = D * 0.6;
  out.push(rect(k0, k1, 1, A - 1, look.keys));
  if (look.rgb) {
    const n = RGB.length;
    for (let i = 0; i < n; i++) out.push(rect(k0 + 0.4, k1 - 0.4, 1.4 + ((A - 2.8) * i) / n, 1.4 + ((A - 2.8) * (i + 1)) / n, RGB[i]!, 0.75));
  }
  if (look.trackpoint) out.push(rect(k1 / 2 + 0.1, k1 / 2 + 1.1, A / 2 - 0.5, A / 2 + 0.5, 0xe0352d));
  out.push(rect(D * 0.68, D - 0.8, A * 0.32, A * 0.68, shade(look.body, 0.08)));
  if (look.rgb) {
    // 본체 옆면(보이는 두 면)에 불빛 줄
    const zz = [z + look.baseH * 0.35, z + look.baseH * 0.6];
    const cs = [0xff3d8b, 0x3dd6ff, 0x3dd6ff, 0xff3d8b];
    out.push({ color: 0xff3d8b, colors: cs, pts: [P(bx, by + ld + 0.05, zz[0]), P(bx + lw, by + ld + 0.05, zz[0]), P(bx + lw, by + ld + 0.05, zz[1]), P(bx, by + ld + 0.05, zz[1])] });
    out.push({ color: 0x3dd6ff, colors: cs, pts: [P(bx + lw + 0.05, by, zz[0]), P(bx + lw + 0.05, by + ld, zz[0]), P(bx + lw + 0.05, by + ld, zz[1]), P(bx + lw + 0.05, by, zz[1])] });
  }

  // 덮개
  const [ox, oy, ow, od] = l.lid;
  out.push(...boxPolys(x + ox, y + oy, top, ow, od, LID_H, look.lid));
  // 덮개의 보이는 넓은 면: pr·pc 는 뒷면(로고), nr·nc 는 화면
  const faceAlongX = alongX;
  const W = faceAlongX ? ow : od;
  const face: FaceFn = (a0, a1, h0, h1, color, alpha) => {
    const pt = (a: number, h: number) => (faceAlongX ? P(x + ox + a, y + oy + od + 0.1, top + h) : P(x + ox + ow + 0.1, y + oy + a, top + h));
    return { color, alpha, pts: [pt(a0, h0), pt(a1, h0), pt(a1, h1), pt(a0, h1)] };
  };
  if (look.hinge) out.push(face(0.4, W - 0.4, 0, 0.9, look.hinge));
  if (facing === 'pr' || facing === 'pc') {
    out.push(...look.logo(face, W, LID_H));
  } else {
    // 검은 테두리 + 화면
    out.push(face(0.5, W - 0.5, 0.6, LID_H - 0.5, 0x1b1d23));
    out.push(face(1, W - 1, 1, LID_H - 1.2, working ? 0xcfe6ff : 0x4a5468));
    if (working) out.push(face(2, W * 0.55, LID_H - 3, LID_H - 2.3, 0x8fb4dc));
    if (look.rgb) out.push(face(1, W - 1, 1, 1.5, 0xff3d8b, 0.8));
  }
  return out;
}

/** 투명 컵: 내용물 → 얼음·빨대 → 반투명 벽 순서로 그린다 */
function clearCup(
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  layers: [number, number][],
  extras: { ice?: boolean; straw?: { color: number; size: number }; inside?: Poly[] } = {},
): Poly[] {
  const out: Poly[] = [];
  const i = 0.35;
  let zz = z;
  for (const [lh, color] of layers) {
    out.push(...boxPolys(x + i, y + i, zz, w - i * 2, w - i * 2, lh, color));
    zz += lh;
  }
  if (extras.ice) {
    for (const [dx, dy] of [
      [0.6, 0.8],
      [w - 2.3, w - 2.1],
    ] as const)
      for (const q of boxPolys(x + dx, y + dy, zz - 0.9, 1.6, 1.6, 1.4, 0xe4f4ff)) out.push({ ...q, alpha: 0.85 });
  }
  if (extras.straw) {
    const s = extras.straw.size;
    out.push(...boxPolys(x + w * 0.58 - s / 2, y + w * 0.32 - s / 2, z + 1, s, s, h + 2.6, extras.straw.color));
  }
  if (extras.inside) out.push(...extras.inside);
  for (const q of boxPolys(x, y, z, w, w, h, 0xe8f3fa, { top: false })) out.push({ ...q, colors: undefined, alpha: 0.28 });
  // 컵 입구 테두리
  const r = 0.35;
  out.push({ color: 0xffffff, alpha: 0.55, pts: [P(x, y + w - r, z + h), P(x + w, y + w - r, z + h), P(x + w, y + w, z + h), P(x, y + w, z + h)] });
  out.push({ color: 0xffffff, alpha: 0.45, pts: [P(x + w - r, y, z + h), P(x + w, y, z + h), P(x + w, y + w, z + h), P(x + w - r, y + w, z + h)] });
  return out;
}

/** 머그: 몸통 + 손잡이(+x 쪽) + 음료 표면 */
function mug(x: number, y: number, z: number, w: number, h: number, color: number, surface: number): Poly[] {
  const out: Poly[] = [];
  out.push(...boxPolys(x, y, z, w, w, h, color));
  const i = 0.55;
  out.push({ color: surface, pts: [P(x + i, y + i, z + h), P(x + w - i, y + i, z + h), P(x + w - i, y + w - i, z + h), P(x + i, y + w - i, z + h)] });
  // 손잡이: 위아래 두 토막 + 바깥 세로대 (가운데가 비어 보이게)
  const hy = y + w / 2 - 0.5;
  out.push(...boxPolys(x + w, hy, z + h - 1.6, 1.1, 1, 0.7, color));
  out.push(...boxPolys(x + w, hy, z + 1, 1.1, 1, 0.7, color));
  out.push(...boxPolys(x + w + 0.6, hy, z + 1, 0.6, 1, h - 1.9, color));
  return out;
}

/** 표면 가운데 작은 무늬 (라떼 아트 등) */
const surfaceDot = (x: number, y: number, z: number, w: number, s: number, color: number): Poly => {
  const c = w / 2;
  return { color, pts: [P(x + c - s / 2, y + c - s / 2, z), P(x + c + s / 2, y + c - s / 2, z), P(x + c + s / 2, y + c + s / 2, z), P(x + c - s / 2, y + c + s / 2, z)] };
};

/** 음료. (x, y) 는 컵 자리(약 4.5 x 4.5) 모서리, z 는 책상 높이 */
export function drinkPolys(kind: DrinkId, x: number, y: number, z: number): Poly[] {
  switch (kind) {
    case 'latte': {
      // 받침 접시 + 흰 머그 + 라떼 아트
      const out: Poly[] = [...boxPolys(x - 0.5, y - 0.5, z, 4.8, 4.8, 0.6, 0xf3efe8)];
      out.push(...mug(x, y, z + 0.6, 3.8, 4.6, 0xf7f4ee, 0xc8915a));
      out.push(surfaceDot(x, y, z + 5.2, 3.8, 1.4, 0xf4e6cf));
      return out;
    }
    case 'chocoLatte': {
      const out = mug(x, y, z, 3.8, 5, 0xb4553d, 0x5c3320);
      // 생크림 한 덩이
      out.push(...boxPolys(x + 1, y + 1, z + 5, 1.8, 1.8, 0.9, 0xfbf5ea));
      out.push(...boxPolys(x + 1.5, y + 1.5, z + 5.9, 0.8, 0.8, 0.5, 0xfffbf4));
      return out;
    }
    case 'strawberrySmoothie': {
      const out = clearCup(x + 0.2, y + 0.2, z, 4.1, 10, [[9, 0xf08aa3]], { straw: { color: 0xe23c52, size: 0.9 } });
      // 위에 딸기 하나
      out.push(...boxPolys(x + 0.9, y + 1.6, z + 9, 1.4, 1.4, 1.3, 0xd8283c));
      out.push(...boxPolys(x + 1.25, y + 1.95, z + 10.3, 0.7, 0.7, 0.4, 0x4f9a3a));
      return out;
    }
    case 'greenTeaLatte':
      return clearCup(x, y, z, 4.5, 8, [
        [3, 0xeef2e2],
        [3.8, 0x8dbf5c],
      ], { ice: true, straw: { color: 0x4f8a3a, size: 0.8 } });
    case 'lemonade': {
      const out = clearCup(x, y, z, 4.5, 8, [[6.8, 0xf5da4c]], { ice: true, straw: { color: 0xf4f4f4, size: 0.8 } });
      // 컵 가장자리에 꽂은 레몬 조각 (+y 쪽 면)
      const cx = x + 1.6;
      const cz = z + 7.4;
      const ring = (r: number) => Array.from({ length: 8 }, (_, i) => {
        const a = (i / 8) * Math.PI * 2;
        return P(cx + Math.cos(a) * r, y + 4.5 + 0.15, cz + Math.sin(a) * r);
      });
      out.push({ color: 0xf2c92a, pts: ring(1.9) });
      out.push({ color: 0xfff3a6, pts: ring(1.3) });
      return out;
    }
    case 'bubbleTea': {
      const w = 4.6;
      // 밀크티 + 아래에 깔린 펄 (보이는 두 면에 점으로)
      const pearls: Poly[] = [];
      const pearl = 0x2a1a14;
      const s = 0.9;
      for (const [a, zz] of [
        [0.6, 0.3],
        [1.8, 0.5],
        [3.0, 0.3],
        [1.2, 1.4],
        [2.5, 1.5],
      ] as const) {
        const f = y + w - 0.3;
        pearls.push({ color: pearl, pts: [P(x + a, f, z + zz), P(x + a + s, f, z + zz), P(x + a + s, f, z + zz + s), P(x + a, f, z + zz + s)] });
        const g = x + w - 0.3;
        pearls.push({ color: pearl, pts: [P(g, y + a, z + zz), P(g, y + a + s, z + zz), P(g, y + a + s, z + zz + s), P(g, y + a, z + zz + s)] });
      }
      return clearCup(x, y, z, w, 9, [[8.2, 0xcf9f72]], { straw: { color: 0xe86a9a, size: 1.4 }, inside: pearls });
    }
    case 'icedAmericano':
    default:
      return clearCup(x, y, z, 4.5, 8, [[6.5, 0x3a2216]], { ice: true, straw: { color: 0x2a2a2e, size: 0.8 } });
  }
}

/** 고르기 화면 미리보기: 화면이 보이는 방향(nr)으로 */
export function laptopPreviewPolys(kind: LaptopId): Poly[] {
  return laptopPolys(kind, 0, 0, 0, DESK_LAYOUT.nr, 'nr', true);
}

export function drinkPreviewPolys(kind: DrinkId): Poly[] {
  return drinkPolys(kind, 0, 0, 0);
}
