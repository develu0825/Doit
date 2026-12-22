import { T } from './map';

/** 바닥 타일 기본색 (미니맵도 같이 쓴다) */
export const TILE_COLOR: Record<T, number> = {
  [T.Grass]: 0x7fc36a,
  [T.Road]: 0x4b4d57,
  [T.Sidewalk]: 0xc9c2b4,
  [T.Crosswalk]: 0x4b4d57,
  [T.Water]: 0x3f8fd8,
  [T.Bridge]: 0xa7a39a,
  [T.Sand]: 0xe8d39a,
  [T.Plaza]: 0xd8cdb8,
  [T.Wood]: 0xc8955c,
  [T.Tile]: 0xeee6da,
  [T.Carpet]: 0x8a5a7a,
  [T.Hill]: 0x5fa556,
  [T.Path]: 0xd9bf8c,
};
