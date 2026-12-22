/** 상점 아이템 카탈로그. 외형은 복셀 상자 목록이라 클라이언트가 캐릭터 위에 그린다. */
export const SLOTS = ['hat', 'face', 'back', 'hand'] as const;
export type Slot = (typeof SLOTS)[number];

export const SLOT_LABELS: Record<Slot, string> = { hat: '모자', face: '얼굴', back: '등', hand: '손' };

/**
 * 캐릭터 로컬 좌표 상자. f=앞, s=옆, z=위.
 * anchor: head = 머리 밑면 기준, body = 몸통 밑면 기준, hand = 오른손 기준
 */
export interface ItemPart {
  anchor: 'head' | 'body' | 'hand';
  f: number;
  s: number;
  z: number;
  fl: number;
  sl: number;
  h: number;
  color: number;
}

export interface ItemDef {
  id: string;
  name: string;
  slot: Slot;
  price: number;
  /** XP 보너스 (0.02 = +2%) */
  buff: number;
  desc: string;
  parts: ItemPart[];
}

const H = (f: number, s: number, z: number, fl: number, sl: number, h: number, color: number): ItemPart => ({ anchor: 'head', f, s, z, fl, sl, h, color });
const B = (f: number, s: number, z: number, fl: number, sl: number, h: number, color: number): ItemPart => ({ anchor: 'body', f, s, z, fl, sl, h, color });
const R = (f: number, s: number, z: number, fl: number, sl: number, h: number, color: number): ItemPart => ({ anchor: 'hand', f, s, z, fl, sl, h, color });

export const ITEMS: ItemDef[] = [
  // ── 모자 ──
  { id: 'cap_red', name: '빨간 캡모자', slot: 'hat', price: 80, buff: 0.01, desc: '야구부 느낌', parts: [H(-6, -6, 12, 12, 12, 4, 0xd8433a), H(6, -4.5, 12, 4, 9, 1.5, 0xb8362e)] },
  { id: 'beanie', name: '털모자', slot: 'hat', price: 120, buff: 0.02, desc: '겨울 밤샘 공부용', parts: [H(-6, -6, 10, 12, 12, 6, 0x3f6fd8), H(-6.2, -6.2, 9, 12.4, 12.4, 2.5, 0xf4f0e6), H(-1.5, -1.5, 16, 3, 3, 3, 0xf4f0e6)] },
  { id: 'grad_cap', name: '학사모', slot: 'hat', price: 300, buff: 0.04, desc: '미리 졸업 기분', parts: [H(-5.5, -5.5, 12, 11, 11, 3, 0x1e1e24), H(-8, -8, 15, 16, 16, 1.5, 0x26262e), H(-0.8, 6, 10, 1.6, 1.6, 6, 0xf0c83a)] },
  { id: 'crown', name: '전교 1등 왕관', slot: 'hat', price: 500, buff: 0.05, desc: '랭킹 1위의 품격', parts: [H(-5.5, -5.5, 12, 11, 11, 3, 0xf0c83a), H(-5.5, -5.5, 15, 2.5, 2.5, 3, 0xf6d860), H(-5.5, 3, 15, 2.5, 2.5, 3, 0xf6d860), H(3, -5.5, 15, 2.5, 2.5, 3, 0xf6d860), H(3, 3, 15, 2.5, 2.5, 3, 0xf6d860), H(5.6, -1, 13, 0.6, 2, 2, 0xd8433a)] },

  // ── 얼굴 ──
  { id: 'glasses', name: '뿔테 안경', slot: 'face', price: 60, buff: 0.01, desc: '똑똑해 보이는 효과', parts: [H(5, -4.5, 4.5, 1, 4, 1, 0x2a2321), H(5, 0.5, 4.5, 1, 4, 1, 0x2a2321), H(5, -4.5, 7, 1, 9, 1, 0x2a2321), H(5, -1, 5.5, 1, 2, 1, 0x2a2321)] },
  { id: 'sunglasses', name: '선글라스', slot: 'face', price: 150, buff: 0.02, desc: '작업도 멋있게', parts: [H(5, -4.8, 4.5, 1, 9.6, 3.5, 0x111116), H(4, -5.6, 6.5, 1, 11.2, 1, 0x111116)] },
  { id: 'headphones', name: '노캔 헤드폰', slot: 'face', price: 200, buff: 0.03, desc: '주변 소음 차단', parts: [H(-1.5, -7, 3, 4, 2, 6, 0x2f2f38), H(-1.5, 5, 3, 4, 2, 6, 0x2f2f38), H(-1, -6.5, 12.5, 2, 13, 2, 0x4a4a58)] },

  // ── 등 ──
  { id: 'backpack', name: '책가방', slot: 'back', price: 100, buff: 0.02, desc: '노트북이 들어있다', parts: [B(-7, -5, 2, 4, 10, 13, 0x3f6fd8), B(-7.5, -4, 6, 1, 8, 5, 0x2f5ab8)] },
  { id: 'cape', name: '용사의 망토', slot: 'back', price: 400, buff: 0.04, desc: '휘날리는 의지', parts: [B(-4.5, -6.5, -12, 1.5, 13, 30, 0xc8473c), B(-4, -6.5, 16, 3, 13, 2, 0xf0c83a)] },
  { id: 'wings', name: '천사 날개', slot: 'back', price: 800, buff: 0.05, desc: '마감 전날의 기적', parts: [B(-6, -14, 6, 2, 9, 14, 0xf4f4f0), B(-6, 5, 6, 2, 9, 14, 0xf4f4f0), B(-6, -17, 12, 2, 4, 8, 0xe8e2d4), B(-6, 13, 12, 2, 4, 8, 0xe8e2d4)] },

  // ── 손 ──
  { id: 'pencil', name: '노란 연필', slot: 'hand', price: 40, buff: 0.01, desc: '기본 중의 기본', parts: [R(3, 3, -1, 2, 2, 13, 0xf0c83a), R(3, 3, 12, 2, 2, 2, 0xf6d2b0), R(3, 3, -2.5, 2, 2, 1.5, 0xd977b0)] },
  { id: 'coffee', name: '아이스 아메리카노', slot: 'hand', price: 70, buff: 0.01, desc: '카페인 충전', parts: [R(1, -0.5, -4, 4, 4, 8, 0x6b4a33), R(1, -0.5, 2, 4, 4, 2, 0xf4f4f0), R(2.5, 1, 4, 1, 1, 5, 0x46b07a)] },
  { id: 'book', name: '두꺼운 전공책', slot: 'hand', price: 90, buff: 0.02, desc: '들고만 있어도 똑똑해짐', parts: [R(-1, -1, -6, 7, 3, 9, 0xc8473c), R(-0.5, -0.5, -5.5, 6, 2, 8, 0xf4f0e6)] },
  { id: 'keyboard', name: '기계식 키보드', slot: 'hand', price: 250, buff: 0.03, desc: '찰칵찰칵 타건감', parts: [R(-2, -3, -3, 12, 5, 2, 0x2f2f38), R(-1.5, -2.5, -1, 11, 4, 1, 0xe8e2d4), R(6, -2.5, -1, 2, 2, 1.2, 0xd8433a)] },
  { id: 'torch', name: '열정의 횃불', slot: 'hand', price: 600, buff: 0.05, desc: '마음을 태우는 불꽃', parts: [R(1, 0.5, -4, 2, 2, 14, 0x7a4e32), R(0, -0.5, 10, 4, 4, 4, 0xe8432e), R(0.5, 0, 13, 3, 3, 3, 0xf58a2c), R(1, 0.5, 15.5, 2, 2, 2, 0xffd34d)] },
];

export const ITEM_BY_ID: Record<string, ItemDef> = Object.fromEntries(ITEMS.map((i) => [i.id, i]));

export type Equipped = Partial<Record<Slot, string>>;

/** 착용 중인 아이템 버프 합 (상한은 xpMultiplier 에서 ITEM_BUFF_CAP 로 자른다) */
export function itemBuff(equipped: Equipped | null | undefined): number {
  if (!equipped) return 0;
  return Object.values(equipped).reduce((sum, id) => sum + (id ? ITEM_BY_ID[id]?.buff ?? 0 : 0), 0);
}

export function equippedItems(equipped: Equipped | null | undefined): ItemDef[] {
  if (!equipped) return [];
  return SLOTS.map((s) => equipped[s]).flatMap((id) => (id && ITEM_BY_ID[id] ? [ITEM_BY_ID[id]] : []));
}
