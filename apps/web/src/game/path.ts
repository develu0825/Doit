/** 격자 A* (8방향, 모서리 가로지르기 금지). 타일 좌표 목록을 돌려준다 (시작 제외). */
export function findPath(
  blocked: boolean[][],
  start: { col: number; row: number },
  goal: { col: number; row: number },
  maxNodes = 6000,
): { col: number; row: number }[] | null {
  const rows = blocked.length;
  const cols = blocked[0]!.length;
  const free = (c: number, r: number) => r >= 0 && r < rows && c >= 0 && c < cols && !blocked[r]![c];
  if (!free(goal.col, goal.row)) return null;

  const key = (c: number, r: number) => r * cols + c;
  const h = (c: number, r: number) => {
    const dx = Math.abs(c - goal.col);
    const dy = Math.abs(r - goal.row);
    return Math.max(dx, dy) + (Math.SQRT2 - 1) * Math.min(dx, dy);
  };
  const g = new Map<number, number>();
  const came = new Map<number, number>();
  const open: { k: number; c: number; r: number; f: number }[] = [];
  const sk = key(start.col, start.row);
  g.set(sk, 0);
  open.push({ k: sk, c: start.col, r: start.row, f: h(start.col, start.row) });
  const closed = new Set<number>();

  while (open.length && closed.size < maxNodes) {
    let bi = 0;
    for (let i = 1; i < open.length; i++) if (open[i]!.f < open[bi]!.f) bi = i;
    const cur = open.splice(bi, 1)[0]!;
    if (closed.has(cur.k)) continue;
    if (cur.c === goal.col && cur.r === goal.row) {
      const path: { col: number; row: number }[] = [];
      let k = cur.k;
      while (k !== sk) {
        path.push({ col: k % cols, row: Math.floor(k / cols) });
        k = came.get(k)!;
      }
      return path.reverse();
    }
    closed.add(cur.k);
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (!dc && !dr) continue;
        const nc = cur.c + dc;
        const nr = cur.r + dr;
        if (!free(nc, nr)) continue;
        if (dc && dr && (!free(cur.c + dc, cur.r) || !free(cur.c, cur.r + dr))) continue;
        const nk = key(nc, nr);
        const ng = g.get(cur.k)! + (dc && dr ? Math.SQRT2 : 1);
        if (ng < (g.get(nk) ?? Infinity)) {
          g.set(nk, ng);
          came.set(nk, cur.k);
          open.push({ k: nk, c: nc, r: nr, f: ng + h(nc, nr) });
        }
      }
    }
  }
  return null;
}
