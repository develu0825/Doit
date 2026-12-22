import { PALETTES, type Appearance, type ItemDef } from '@doit/shared';
import { boxPolys, shade, type Poly } from '../voxel';

/** 타일 축 기준 바라보는 방향. +col=화면 오른쪽 아래, +row=왼쪽 아래(정면), -col=왼쪽 위, -row=오른쪽 위 */
export type Facing = 'pc' | 'pr' | 'nc' | 'nr';
/** work = 앉아서 타이핑 */
export type Pose = 'stand' | 'walk' | 'sit' | 'work';

interface Part {
  /** 로컬 좌표: f=앞쪽, s=옆(오른손 +), z=위 */
  f: number;
  s: number;
  z: number;
  fl: number;
  sl: number;
  h: number;
  color: number;
}

/** 로컬 상자를 방향에 맞춰 월드 축 상자로 회전 (90도 단위라 상자 그대로 유지) */
function toWorld(p: Part, facing: Facing) {
  const rot = (f: number, s: number): [number, number] => {
    switch (facing) {
      case 'pc': return [f, -s];
      case 'pr': return [s, f];
      case 'nc': return [-f, s];
      case 'nr': return [-s, -f];
    }
  };
  const a = rot(p.f, p.s);
  const b = rot(p.f + p.fl, p.s + p.sl);
  return {
    x: Math.min(a[0], b[0]),
    y: Math.min(a[1], b[1]),
    w: Math.abs(a[0] - b[0]),
    d: Math.abs(a[1] - b[1]),
  };
}

/** 복셀 사람 폴리곤 (원점 = 발밑 중앙). frame 은 걷기 애니메이션 단계 (0~3). */
export function avatarPolys(a: Appearance, facing: Facing, pose: Pose, frame = 0, items: ItemDef[] = []): Poly[] {
  const skin = PALETTES.skin[a.skin]!;
  const hair = PALETTES.hair[a.hair]!;
  const top = PALETTES.top[a.top]!;
  const bottom = PALETTES.bottom[a.bottom]!;
  const shoes = PALETTES.shoes[a.shoes]!;
  const eye = 0x1e1a24;

  // 걷기 동작은 작게: 다리만 살짝, 몸은 흔들지 않는다
  const swing = pose === 'walk' ? [0, 1.4, 0, -1.4][frame % 4]! : 0;
  const bob = 0;
  const sit = pose === 'sit' || pose === 'work';
  const typing = pose === 'work';
  const base = sit ? 14 : 0; // 앉으면 엉덩이 높이
  const parts: Part[] = [];
  const add = (f: number, s: number, z: number, fl: number, sl: number, h: number, color: number) =>
    parts.push({ f, s, z, fl, sl, h, color });

  // 다리 + 신발
  for (const side of [-1, 1] as const) {
    const s0 = side < 0 ? -5 : 1;
    if (sit) {
      add(-2, s0, base, 9, 4, 5, bottom); // 허벅지 (앞으로)
      add(5, s0, 3, 3, 4, base - 3 + 2, bottom); // 정강이
      add(5, s0, 0, 5, 4, 3, shoes);
    } else {
      const off = side < 0 ? swing : -swing;
      add(-2 + off, s0, 3 + bob, 4, 4, 19, bottom);
      add(-2 + off, s0, 0 + bob, 6, 4, 3, shoes);
    }
  }

  const zt = sit ? base + 3 : 22 + bob; // 몸통 시작 높이
  add(-3, -6, zt, 6, 12, 18, top); // 몸통
  add(-3, -6, zt - 2, 6, 12, 2, shade(bottom, -0.1)); // 허리

  // 팔: 위는 소매, 아래는 손
  const handOff = sit ? 3 : swing;
  for (const side of [-1, 1] as const) {
    const s0 = side < 0 ? -9 : 6;
    const off = sit ? 3 : side < 0 ? -swing : swing;
    add(-2 + off, s0, zt + 8, 4, 3, 10, top);
    if (typing) {
      // 팔을 앞으로 뻗고 손이 번갈아 살짝 오르내린다
      const tap = (frame + (side < 0 ? 0 : 1)) % 2 ? 0.8 : 0;
      add(2 + off, s0, zt + 5 + tap, 6, 3, 4, skin);
    } else add(-2 + off, s0, zt + 2, 4, 3, 6, skin);
  }

  // 머리
  const zh = zt + 18;
  add(-5, -5, zh, 10, 10, 12, skin);
  // 눈 (얼굴 앞면에 얇게)
  add(5, -3.5, zh + 5, 0.6, 2, 2.5, eye);
  add(5, 1.5, zh + 5, 0.6, 2, 2.5, eye);

  // 머리카락
  const hairTop = () => add(-5.5, -5.5, zh + 9, 11, 11, 4.5, hair);
  switch (a.hairStyle) {
    case 'short':
      hairTop();
      add(-5.5, -5.5, zh + 4, 4, 11, 5, hair); // 뒤
      add(-2, -5.5, zh + 7, 5, 1.5, 2, hair); // 옆머리
      add(-2, 4, zh + 7, 5, 1.5, 2, hair);
      break;
    case 'long':
      hairTop();
      add(-5.5, -5.5, zh - 10, 4, 11, 19, hair);
      add(-2, -5.5, zh - 2, 5, 1.5, 11, hair);
      add(-2, 4, zh - 2, 5, 1.5, 11, hair);
      break;
    case 'bob':
      hairTop();
      add(-5.5, -5.5, zh + 1, 4, 11, 8, hair);
      add(-2, -6, zh + 1, 7, 1.5, 8, hair);
      add(-2, 4.5, zh + 1, 7, 1.5, 8, hair);
      add(3, -5.5, zh + 9, 2.5, 11, 2.5, hair); // 앞머리
      break;
    case 'spiky':
      hairTop();
      add(-5.5, -5.5, zh + 4, 4, 11, 5, hair);
      add(-4, -4, zh + 13, 3, 3, 3, hair);
      add(-1, 1, zh + 13, 3, 3, 4, hair);
      add(1, -3, zh + 13, 3, 3, 2.5, hair);
      break;
  }

  // 장비
  for (const item of items) {
    for (const p of item.parts) {
      if (p.anchor === 'head') add(p.f, p.s, zh + p.z, p.fl, p.sl, p.h, p.color);
      else if (p.anchor === 'body') add(p.f, p.s, zt + p.z, p.fl, p.sl, p.h, p.color);
      else add(-2 + handOff + p.f, 6 + p.s, zt + 2 + p.z, p.fl, p.sl, p.h, p.color);
    }
  }

  return partsToPolys(parts, facing);
}

/** 화가 순서: 뒤(x+y 작은 것) → 앞, 같은 위치면 아래 → 위 */
function partsToPolys(parts: Part[], facing: Facing): Poly[] {
  const boxes = parts.map((p) => ({ ...toWorld(p, facing), z: p.z, h: p.h, color: p.color }));
  boxes.sort((A, B) => A.x + A.w / 2 + A.y + A.d / 2 - (B.x + B.w / 2 + B.y + B.d / 2) || A.z - B.z);
  return boxes.flatMap((b) => boxPolys(b.x, b.y, b.z, b.w, b.d, b.h, b.color));
}

/** 아이템만 따로 (상점 아이콘용) */
export function itemPolys(item: ItemDef, facing: Facing = 'pr'): Poly[] {
  return partsToPolys(
    item.parts.map((p) => ({ f: p.f, s: p.s, z: p.z, fl: p.fl, sl: p.sl, h: p.h, color: p.color })),
    facing,
  );
}

/** 그림자 타원 크기 등 공용 상수 */
export const AVATAR_HEIGHT = 56;
