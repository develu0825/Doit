export const TILE_W = 64;
export const TILE_H = 32;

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
