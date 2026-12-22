/** 복셀 캐릭터 외형. 팔레트 인덱스만 저장하고 색은 클라이언트가 해석한다. */
export const PALETTES = {
  skin: [0xf6d2b0, 0xeab98f, 0xd39a6a, 0xa8714a, 0x7a4e32],
  hair: [0x2b2321, 0x5a3524, 0x8a4b2a, 0xd9672b, 0xf0c94a, 0xe8e2d4, 0x4a6fd1, 0xd45a9a],
  top: [0xf4f4f0, 0x4fa3e0, 0xf0c83a, 0x2f2f38, 0xe05a4a, 0x46b07a, 0xd977b0, 0x8a6ff0],
  bottom: [0x2a2f5a, 0x2b2b30, 0xd8a640, 0x8a5a34, 0x3f6fa8, 0x7a3c8a, 0xc8473c, 0xe8e2d4],
  shoes: [0x3a2620, 0x1e1e24, 0xf4f4f0, 0xc8473c],
} as const;

export const HAIR_STYLES = ['short', 'long', 'spiky', 'bob'] as const;
export type HairStyle = (typeof HAIR_STYLES)[number];

export interface Appearance {
  skin: number;
  hair: number;
  hairStyle: HairStyle;
  top: number;
  bottom: number;
  shoes: number;
}

export type PaletteKey = keyof typeof PALETTES;

export const DEFAULT_APPEARANCE: Appearance = { skin: 0, hair: 1, hairStyle: 'short', top: 1, bottom: 0, shoes: 0 };

export function randomAppearance(rand: () => number = Math.random): Appearance {
  const pick = (n: number) => Math.floor(rand() * n);
  return {
    skin: pick(PALETTES.skin.length),
    hair: pick(PALETTES.hair.length),
    hairStyle: HAIR_STYLES[pick(HAIR_STYLES.length)]!,
    top: pick(PALETTES.top.length),
    bottom: pick(PALETTES.bottom.length),
    shoes: pick(PALETTES.shoes.length),
  };
}

/** 잘못된 값이 들어와도 그릴 수 있게 보정한다. */
export function normalizeAppearance(a: Partial<Appearance> | null | undefined): Appearance {
  const idx = (k: PaletteKey) => {
    const v = a?.[k];
    return typeof v === 'number' && v >= 0 && v < PALETTES[k].length ? Math.floor(v) : DEFAULT_APPEARANCE[k];
  };
  return {
    skin: idx('skin'),
    hair: idx('hair'),
    hairStyle: HAIR_STYLES.includes(a?.hairStyle as HairStyle) ? (a!.hairStyle as HairStyle) : DEFAULT_APPEARANCE.hairStyle,
    top: idx('top'),
    bottom: idx('bottom'),
    shoes: idx('shoes'),
  };
}
