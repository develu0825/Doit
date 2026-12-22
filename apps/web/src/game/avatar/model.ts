import { PALETTES, actFits, type ActId, type Appearance, type ItemDef } from '@doit/shared';
import { shade, type Poly } from '../voxel';

/** 타일 축 기준 바라보는 방향. +col=화면 오른쪽 아래, +row=왼쪽 아래(정면), -col=왼쪽 위, -row=오른쪽 위 */
export type Facing = 'pc' | 'pr' | 'nc' | 'nr';
/** work = 앉아서 타이핑, sleep = 책상에 엎드려 잠, lie = 소파에 누워 잠, lean = 빈백에 기대 잠 */
export type Pose = 'stand' | 'walk' | 'sit' | 'work' | 'sleep' | 'lie' | 'lean';

/** 동작(춤 등)을 얹을 수 있는 자세 */
export const postureOf = (pose: Pose): 'stand' | 'sit' | 'other' => (pose === 'stand' ? 'stand' : pose === 'sit' ? 'sit' : 'other');

/** 이 자세에서 실제로 보여줄 동작 (못 하는 자세면 null) */
export const shownAct = (pose: Pose, act: ActId | null | undefined): ActId | null => (act && actFits(act, postureOf(pose)) ? act : null);

/** 동작별 한 프레임 길이(ms)와 프레임 수 */
export const ACT_FRAMES: Record<ActId, { ms: number; n: number }> = {
  dance: { ms: 190, n: 8 },
  guitar: { ms: 170, n: 4 },
  wave: { ms: 150, n: 4 },
  cheer: { ms: 120, n: 6 },
};

export interface Part {
  /** 로컬 좌표: f=앞쪽, s=옆(오른손 +), z=위 */
  f: number;
  s: number;
  z: number;
  fl: number;
  sl: number;
  h: number;
  color: number;
}

/** 방향 이름 → 각도 (타일 축 기준, 라디안). +col = 0 */
export const FACING_ANGLE: Record<Facing, number> = { pc: 0, pr: Math.PI / 2, nc: Math.PI, nr: -Math.PI / 2 };

/** 이동 방향을 16방향으로 끊는다 (너무 자주 다시 그리지 않게) */
export function quantizeAngle(a: number, steps = 16) {
  const k = (Math.PI * 2) / steps;
  return Math.round(a / k) * k;
}

/** 복셀 사람 폴리곤 (원점 = 발밑 중앙). frame 은 걷기 애니메이션 단계 (0~3). */
/** facing 은 4방향 이름 또는 각도(라디안) */
/**
 * out 을 넘기면 엎드려 잘 때 책상 위로 올라가는 상체(몸통·팔·머리)를 out.upper 로 따로 돌려준다.
 * 책상이 캐릭터보다 앞에 있으면 책상이 머리를 덮으니, 상체만 책상보다 앞에 그리기 위해서다.
 */
/** act 는 춤·기타 같은 동작. 서 있거나(전부) 앉아 있을 때(기타·손 흔들기)만 얹는다 */
export function avatarPolys(
  a: Appearance,
  facing: Facing | number,
  pose: Pose,
  frame = 0,
  items: ItemDef[] = [],
  out?: { upper?: Poly[] },
  actIn: ActId | null = null,
): Poly[] {
  const skin = PALETTES.skin[a.skin]!;
  const hair = PALETTES.hair[a.hair]!;
  const top = PALETTES.top[a.top]!;
  const bottom = PALETTES.bottom[a.bottom]!;
  const shoes = PALETTES.shoes[a.shoes]!;
  const eye = 0x1e1a24;

  // 걷기 동작은 작게: 다리만 살짝, 몸은 흔들지 않는다
  const swing = pose === 'walk' ? [0, 1.4, 0, -1.4][frame % 4]! : 0;
  const bob = 0;
  const sit = pose === 'sit' || pose === 'work' || pose === 'sleep';
  const typing = pose === 'work';
  const base = sit ? 15 : 0; // 앉으면 엉덩이 높이 (= 의자 앉는 판 윗면)
  const act = shownAct(pose, actIn);
  const dance = act === 'dance' ? DANCE[frame % DANCE.length]! : null;
  const parts: Part[] = [];
  const add = (f: number, s: number, z: number, fl: number, sl: number, h: number, color: number) =>
    parts.push({ f, s, z, fl, sl, h, color });

  if (pose === 'lie') {
    // 소파에 반듯이 누워 자는 자세 (얼굴이 위). 앞(f) 방향이 머리 쪽. 쿠션에 살짝 파묻히게
    const z = 11;
    add(-22, -5, z, 5, 4, 5, shoes);
    add(-22, 1, z, 5, 4, 5, shoes);
    add(-17, -5, z, 15, 4, 4.5, bottom);
    add(-17, 1, z, 15, 4, 4.5, bottom);
    add(-2, -6, z, 15, 12, 6, top);
    add(1, -8.5, z + 0.3, 11, 2.5, 4.5, top);
    add(1, 6, z + 0.3, 11, 2.5, 4.5, top);
    add(4, -4, z + 6, 5, 8, 1.2, skin); // 배 위에 포갠 손
    // 머리: 베개(z 16) 위에 얼굴이 위로. 머리카락은 정수리 쪽과 아래로
    const hz = 14.5;
    add(26.5, -5.5, hz - 1, 3, 11, 9, hair);
    add(16, -5, hz, 11, 10, 9, skin);
    add(23, -5.3, hz + 8.6, 4, 10.6, 0.8, hair); // 앞머리
    add(19, -3.5, hz + 9, 1.2, 2.2, 0.5, eye); // 감은 눈
    add(19, 1.3, hz + 9, 1.2, 2.2, 0.5, eye);
    return partsToPolys(parts, facing);
  }
  if (pose === 'lean') {
    // 빈백에 푹 기댄 자세: 엉덩이는 낮고, 상체는 뒤로 눕고, 다리는 앞으로 쭉
    const z = 6;
    for (const s0 of [-5, 1]) {
      add(0, s0, z, 12, 4, 5, bottom);
      add(12, s0, 0, 4, 4, 7, bottom);
      add(12, s0, 0, 6, 4, 3, shoes);
    }
    add(-9, -6, z + 4, 9, 12, 12, top);
    add(-6, -9, z + 6, 8, 3, 4, top);
    add(-6, 6, z + 6, 8, 3, 4, top);
    add(1, -8, z + 6, 3, 16, 3, skin);
    add(-16, -5, z + 10, 10, 10, 11, skin);
    add(-17, -5.5, z + 10, 3, 11, 12, hair);
    add(-16.5, -5.5, z + 19, 11, 11, 3, hair);
    return partsToPolys(parts, facing);
  }


  // 다리 + 신발
  for (const side of [-1, 1] as const) {
    const s0 = side < 0 ? -5 : 1;
    if (sit) {
      // 의자 앉는 판(중심에서 ±8, 높이 15) 밖으로 무릎을 빼서 정강이가 판을 뚫지 않게
      add(-2, s0, base, 11.5, 4, 5, bottom); // 허벅지 (앞으로)
      add(8.5, s0, 3, 3.5, 4, base - 3 + 2, bottom); // 정강이
      add(8.5, s0, 0, 5.5, 4, 3, shoes);
    } else {
      const off = side < 0 ? swing : -swing;
      // 춤출 때 한쪽 무릎을 살짝 든다
      const up = dance && dance.leg === side ? 2.5 : 0;
      add(-2 + off + up * 0.4, s0, 3 + bob + up, 4, 4, 19 - up * 0.4, bottom);
      add(-2 + off + up * 0.4, s0, 0 + bob + up, 6, 4, 3, shoes);
    }
  }

  const zt = sit ? base + 3 : 22 + bob; // 몸통 시작 높이

  if (pose === 'sleep') {
    // 책상에 엎드려 자는 자세: 상체를 거의 눕히듯 숙여 책상 위로 팔과 머리를 올린다
    // (책상은 바라보는 쪽 한 칸 앞, 가장자리 f ≈ 16, 높이 ≈ 26)
    const legs = parts.length;
    add(-1, -6, zt, 7, 12, 8, top);
    add(3, -6, zt + 5, 12, 12, 6, top);
    add(12, -9, zt + 9, 12, 3, 3, top);
    add(12, 6, zt + 9, 12, 3, 3, top);
    add(22, -8, zt + 9, 4, 16, 3, top);
    add(21.5, -6, zt + 9.2, 3, 3, 2.6, skin);
    add(21.5, 3, zt + 9.2, 3, 3, 2.6, skin);
    const zh = zt + 11.5;
    add(17, -5, zh, 11, 10, 9, skin);
    add(16.5, -5.5, zh + 6, 12, 11, 4.5, hair);
    add(16, -5.5, zh - 0.5, 2.5, 11, 9, hair);
    if (!out) return partsToPolys(parts, facing);
    out.upper = partsToPolys(parts.slice(legs), facing);
    return partsToPolys(parts.slice(0, legs), facing);
  }
  const legsEnd = parts.length;
  add(-3, -6, zt, 6, 12, 18, top); // 몸통
  add(-3, -6, zt - 2, 6, 12, 2, shade(bottom, -0.1)); // 허리

  // 팔: 위는 소매, 아래는 손
  const handOff = sit ? 3 : swing;
  if (act) actArms(add, act, frame, zt, top, skin, dance);
  else for (const side of [-1, 1] as const) {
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
      else if (!act) add(-2 + handOff + p.f, 6 + p.s, zt + 2 + p.z, p.fl, p.sl, p.h, p.color); // 동작 중엔 손이 바빠서 손 아이템은 잠깐 내려 둔다
    }
  }

  if (act) {
    // 상체 흔들기(춤), 고개 까딱(기타), 점프(만세)
    const sway = dance?.sway ?? 0;
    const nod = act === 'guitar' && frame % 2 ? 0.6 : 0;
    const jump = act === 'cheer' ? CHEER_LIFT[frame % CHEER_LIFT.length]! : (dance?.hop ?? 0);
    parts.forEach((p, i) => {
      p.z += jump;
      if (i < legsEnd) return;
      p.s += sway;
      p.z += nod;
    });
  }

  return partsToPolys(parts, facing);
}

type Add = (f: number, s: number, z: number, fl: number, sl: number, h: number, color: number) => void;
type ArmPose = 'down' | 'up' | 'out' | 'clap';

/** 춤 8박자: 상체 기울기, 드는 다리(-1 왼, 1 오른, 0 없음), 양팔 모양, 깡충 높이 */
const DANCE: { sway: number; leg: -1 | 0 | 1; l: ArmPose; r: ArmPose; hop: number }[] = [
  { sway: -1.2, leg: -1, l: 'up', r: 'out', hop: 0 },
  { sway: 0, leg: 0, l: 'out', r: 'out', hop: 0 },
  { sway: 1.2, leg: 1, l: 'out', r: 'up', hop: 0 },
  { sway: 0, leg: 0, l: 'clap', r: 'clap', hop: 0 },
  { sway: -1.2, leg: -1, l: 'up', r: 'out', hop: 0 },
  { sway: 0, leg: 0, l: 'out', r: 'out', hop: 0 },
  { sway: 0, leg: 0, l: 'up', r: 'up', hop: 2.5 },
  { sway: 0, leg: 0, l: 'clap', r: 'clap', hop: 0 },
];
/** 만세 점프 높이 (살짝 움츠렸다가 폴짝) */
const CHEER_LIFT = [0, 0, 3, 5.5, 3, 0];

const GUITAR = { body: 0xd0904e, side: 0x8f5a2c, hole: 0x2e1c12, neck: 0x6b4426, head: 0x3a2416 };

/** 동작 중인 팔 (+기타). 왼팔 s0=-9, 오른팔 s0=6 */
function actArms(add: Add, act: ActId, frame: number, zt: number, top: number, skin: number, dance: (typeof DANCE)[number] | null) {
  const arm = (side: -1 | 1, kind: ArmPose, wiggle = 0) => {
    const s0 = side < 0 ? -9 : 6;
    if (kind === 'up') {
      // 팔을 머리 옆으로 쭉 올린다
      add(-2, s0, zt + 15, 4, 3, 9, top);
      add(-2, s0 + wiggle, zt + 23.5, 4, 3, 5, skin);
    } else if (kind === 'out') {
      // 옆으로 쭉 편 팔
      add(-2, side < 0 ? -12 : 6, zt + 14, 4, 6, 3.5, top);
      add(-2, side < 0 ? -15 : 12, zt + 14, 4, 3, 3.5, skin);
    } else if (kind === 'clap') {
      // 가슴 앞에서 짝
      add(0, s0, zt + 9, 4, 3, 9, top);
      add(4, side < 0 ? -3.5 : 0.5, zt + 9, 4, 3, 4, skin);
    } else {
      add(-2, s0, zt + 8, 4, 3, 10, top);
      add(-2, s0, zt + 2, 4, 3, 6, skin);
    }
  };
  if (act === 'dance' && dance) {
    arm(-1, dance.l);
    arm(1, dance.r);
  } else if (act === 'cheer') {
    // 만세: 두 팔 번쩍, 뛰어오를 때 손을 흔든다
    const w = frame % 2 ? 0.8 : -0.8;
    arm(-1, 'up', -w);
    arm(1, 'up', w);
  } else if (act === 'wave') {
    // 오른손을 들어 좌우로 흔든다
    arm(-1, 'down');
    arm(1, 'up', [0, 1.6, 0, -1.2][frame % 4]!);
  } else if (act === 'guitar') {
    // 작은 통기타를 몸 앞에 비스듬히 (몸통은 오른쪽 아래, 넥은 왼쪽 위로)
    add(3, -3, zt + 2, 3, 8, 8, GUITAR.side);
    add(3.6, -2.4, zt + 2.6, 2.6, 6.8, 6.8, GUITAR.body);
    add(6.1, -0.2, zt + 5, 0.6, 2.4, 2.4, GUITAR.hole);
    add(4, -5.5, zt + 8.5, 1.8, 2.5, 2, GUITAR.neck);
    add(4, -8, zt + 10, 1.8, 2.5, 2, GUITAR.neck);
    add(4, -10.5, zt + 11.5, 1.8, 2.5, 2, GUITAR.neck);
    add(3.8, -13, zt + 12.8, 2.2, 2.8, 2.6, GUITAR.head);
    // 왼손은 넥을 잡고
    add(-1, -9, zt + 9, 4, 3, 9, top);
    add(3, -10.2, zt + 9.8, 3, 2.6, 3, skin);
    // 오른손은 줄을 튕긴다 (위아래로)
    const strum = [0, 2, 0, -1.5][frame % 4]!;
    add(0, 6, zt + 6, 4, 3, 10, top);
    add(5.6, 2.5, zt + 5.5 + strum, 3, 3, 3, skin);
  }
}

const projPt = (x: number, y: number, z: number): [number, number] => [x - y, (x + y) / 2 - z];

/**
 * 로컬 상자들을 angle 만큼 돌려서 그린다. 45도 같은 비스듬한 방향도 되도록 상자를 직접 회전·투영한다.
 * 로컬 (f, s): 앞쪽 = (cos, sin), 오른쪽 = (sin, -cos)
 */
export function partsToPolys(parts: Part[], facing: Facing | number): Poly[] {
  const a = typeof facing === 'number' ? facing : FACING_ANGLE[facing];
  const ca = Math.cos(a);
  const sa = Math.sin(a);
  const W = (f: number, s: number): [number, number] => [f * ca + s * sa, f * sa - s * ca];
  const boxes = parts.map((p) => {
    const c = [W(p.f, p.s), W(p.f + p.fl, p.s), W(p.f + p.fl, p.s + p.sl), W(p.f, p.s + p.sl)];
    const cx = (c[0]![0] + c[2]![0]) / 2;
    const cy = (c[0]![1] + c[2]![1]) / 2;
    return { c, cx, cy, z: p.z, h: p.h, color: p.color };
  });
  // 화가 순서: 뒤(x+y 작은 것) → 앞, 같은 위치면 아래 → 위.
  // 거의 같은 위치(머리·머리카락처럼 겹친 칸)는 부동소수 오차로 앞뒤가 뒤집히지 않게 z 로 가른다
  // (춤 등으로 상체가 흔들리면 x+y 에 미세 오차가 생겨, 이게 없으면 머리카락이 머리 뒤로 가 '머리가 벗겨진다')
  boxes.sort((A, B) => {
    const d = A.cx + A.cy - (B.cx + B.cy);
    return Math.abs(d) > 1e-6 ? d : A.z - B.z;
  });
  const out: Poly[] = [];
  for (const b of boxes) {
    const z0 = b.z;
    const z1 = b.z + b.h;
    // 옆면: 바깥 법선이 카메라 쪽(+x 또는 +y)을 보는 면만
    for (let i = 0; i < 4; i++) {
      const p0 = b.c[i]!;
      const p1 = b.c[(i + 1) % 4]!;
      let nx = p1[1] - p0[1];
      let ny = -(p1[0] - p0[0]);
      // 법선이 상자 바깥(중심 반대쪽)을 향하도록
      const ox = (p0[0] + p1[0]) / 2 - b.cx;
      const oy = (p0[1] + p1[1]) / 2 - b.cy;
      if (nx * ox + ny * oy < 0) {
        nx = -nx;
        ny = -ny;
      }
      const len = Math.hypot(nx, ny) || 1;
      nx /= len;
      ny /= len;
      if (nx + ny <= 0.001) continue;
      // 왼쪽(+y) 면은 기본색, 오른쪽(+x) 면은 어둡게. 비스듬한 면은 그 사이
      const amt = -0.1 * (1 + nx - ny);
      const col = shade(b.color, amt);
      const lo = shade(b.color, amt - 0.08);
      out.push({ color: col, pts: [projPt(p0[0], p0[1], z0), projPt(p1[0], p1[1], z0), projPt(p1[0], p1[1], z1), projPt(p0[0], p0[1], z1)], colors: b.h >= 6 ? [lo, lo, col, col] : undefined });
    }
    out.push({ color: shade(b.color, 0.12), pts: b.c.map(([x, y]) => projPt(x, y, z1)) });
  }
  return out;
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
