import Phaser from 'phaser';

/**
 * 정적인 그래픽을 텍스처로 한 번 구워 둔다.
 * Phaser Graphics 는 매 프레임 명령을 다시 실행해서 수만 개 명령이면 CPU 병목이 된다.
 *
 * - 작은 것들은 텍스처 한 장(아틀라스)에 모아 굽고 프레임으로 잘라 쓴다 (프레임버퍼 하나 → 굽는 시간 대폭 감소)
 * - 바닥·벽처럼 큰 것만 따로 굽는다
 * - 층별로 결과를 기억해 두고, 다시 오면 굽지 않고 그대로 쓴다
 */

export interface Bounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

const BOUNDS = new WeakMap<Phaser.GameObjects.Graphics, Bounds>();
const STATIC = new WeakSet<Phaser.GameObjects.Graphics>();

/** 그린 범위를 기록한다 (fillPolys 등에서 호출) */
export function trackBounds(g: Phaser.GameObjects.Graphics, x0: number, y0: number, x1: number, y1: number) {
  const b = BOUNDS.get(g);
  if (!b) BOUNDS.set(g, { minX: x0, minY: y0, maxX: x1, maxY: y1 });
  else {
    b.minX = Math.min(b.minX, x0);
    b.minY = Math.min(b.minY, y0);
    b.maxX = Math.max(b.maxX, x1);
    b.maxY = Math.max(b.maxY, y1);
  }
}

/** 이 그래픽은 다시 안 그리니 구워도 된다 */
export function markStatic<T extends Phaser.GameObjects.Graphics>(g: T): T {
  STATIC.add(g);
  return g;
}

const MAX_TEX = 4096;
const ATLAS = 4096;
const BIG = 1024; // 이보다 크면 따로 굽는다

interface Placed {
  key: string;
  frame: string | null;
  x: number;
  y: number;
  scale: number;
  depth: number;
  alpha: number;
  blend: number;
}

/** 층별로 구운 결과 (같은 순서로 다시 만들면 그대로 재사용) */
const CACHE = new Map<string, Placed[]>();

/**
 * 지금 있는 곳 말고 다른 곳에서 구워 둔 텍스처를 버린다 (GPU 메모리: 4096² 한 장이 64MB).
 * 다른 곳으로 옮길 때 다시 굽지만, 그동안은 로딩 화면이 가린다.
 */
export function evictBakedExcept(scene: Phaser.Scene, keepKey: string) {
  for (const key of [...CACHE.keys()]) {
    if (key === keepKey) continue;
    for (const p of CACHE.get(key)!) if (scene.textures.exists(p.key)) scene.textures.remove(p.key);
    CACHE.delete(key);
  }
}

export function bakeStatic(scene: Phaser.Scene, cacheKey: string, quality = Math.min(1.5, (window.devicePixelRatio || 1) * 1.25)) {
  const list = (scene.children.list.slice() as Phaser.GameObjects.GameObject[]).filter(
    (o): o is Phaser.GameObjects.Graphics => o instanceof Phaser.GameObjects.Graphics && STATIC.has(o),
  );

  const cached = CACHE.get(cacheKey);
  if (cached && cached.length === list.length && cached.every((p) => scene.textures.exists(p.key))) {
    // 이미 구워 둔 층: 그래픽은 버리고 이미지만 놓는다
    list.forEach((g, i) => {
      const p = cached[i]!;
      const img = p.frame ? scene.add.image(p.x, p.y, p.key, p.frame) : scene.add.image(p.x, p.y, p.key);
      img.setOrigin(0, 0).setScale(1 / p.scale).setDepth(p.depth).setAlpha(p.alpha).setBlendMode(p.blend);
      g.destroy();
    });
    return;
  }

  const placed: Placed[] = [];
  // 아틀라스 줄 단위 배치
  let atlas: Phaser.Textures.DynamicTexture | null = null;
  let atlasKey = '';
  let cx = 0;
  let cy = 0;
  let rowH = 0;
  let atlasN = 0;
  // 먼저 아틀라스에 들어갈 것들의 자리만 계산해서, 아틀라스를 필요한 높이만큼만 만든다 (빈 공간 = 낭비되는 GPU 메모리)
  const atlasHeights: number[] = [];
  {
    let px = 0;
    let py = 0;
    let ph0 = 0;
    let open = false;
    for (const g of list) {
      const b = BOUNDS.get(g);
      if (!b) continue;
      const w = b.maxX - b.minX + 4;
      const h = b.maxY - b.minY + 4;
      if (w > BIG || h > BIG) continue;
      const pw = Math.ceil(w * quality) + 2;
      const ph = Math.ceil(h * quality) + 2;
      if (!open || px + pw > ATLAS) {
        px = 0;
        py += ph0;
        ph0 = 0;
      }
      if (!open || py + ph > ATLAS) {
        if (open) atlasHeights.push(py);
        open = true;
        px = 0;
        py = 0;
        ph0 = 0;
      }
      px += pw;
      ph0 = Math.max(ph0, ph);
    }
    if (open) atlasHeights.push(py + ph0);
  }
  const newAtlas = () => {
    const h = Math.min(ATLAS, Math.ceil((atlasHeights[atlasN] ?? ATLAS) / 64) * 64);
    atlasKey = `bake-${cacheKey}-atlas-${atlasN++}`;
    if (scene.textures.exists(atlasKey)) scene.textures.remove(atlasKey);
    atlas = scene.textures.addDynamicTexture(atlasKey, ATLAS, h)!;
    cx = 0;
    cy = 0;
    rowH = 0;
  };

  let bigN = 0;
  const prof = { bigMs: 0, atlasMs: 0, bigCmds: 0, atlasCmds: 0, n: list.length, big: [] as string[] };
  list.forEach((g) => {
    const t0 = performance.now();
    const b = BOUNDS.get(g);
    if (!b) {
      placed.push({ key: '__MISSING', frame: null, x: 0, y: 0, scale: 1, depth: 0, alpha: 0, blend: 0 });
      g.destroy();
      return;
    }
    const pad = 2;
    const w = b.maxX - b.minX + pad * 2;
    const h = b.maxY - b.minY + pad * 2;
    const ox = b.minX - pad;
    const oy = b.minY - pad;

    if (w > BIG || h > BIG) {
      // 큰 것(벽·바닥 그림자): 대부분 부드러운 그라디언트라 해상도를 낮춰도 티가 안 난다.
      // 거대한 텍스처를 만들고 채우는 비용이 크므로 배율을 낮춰 따로 굽는다
      const S = Math.min(1.1, quality, MAX_TEX / w, MAX_TEX / h);
      const key = `bake-${cacheKey}-big-${bigN++}`;
      if (scene.textures.exists(key)) scene.textures.remove(key);
      const dt = scene.textures.addDynamicTexture(key, Math.ceil(w * S), Math.ceil(h * S))!;
      g.setScale(S);
      dt.draw(g, -ox * S, -oy * S);
      prof.bigMs += performance.now() - t0;
      prof.bigCmds += g.commandBuffer.length;
      prof.big.push(`${Math.ceil(w * S)}x${Math.ceil(h * S)}:${g.commandBuffer.length}:${(performance.now() - t0).toFixed(0)}ms`);
      placed.push({ key, frame: null, x: ox, y: oy, scale: S, depth: g.depth, alpha: g.alpha, blend: g.blendMode as number });
    } else {
      const S = quality;
      const pw = Math.ceil(w * S) + 2;
      const ph = Math.ceil(h * S) + 2;
      if (!atlas || cx + pw > ATLAS) {
        cx = 0;
        cy += rowH;
        rowH = 0;
      }
      if (!atlas || cy + ph > ATLAS) newAtlas();
      const a = atlas!;
      g.setScale(S);
      a.draw(g, cx - ox * S, cy - oy * S);
      const frame = `f${placed.length}`;
      a.add(frame, 0, cx, cy, pw - 2, ph - 2);
      placed.push({ key: atlasKey, frame, x: ox, y: oy, scale: S, depth: g.depth, alpha: g.alpha, blend: g.blendMode as number });
      cx += pw;
      rowH = Math.max(rowH, ph);
      prof.atlasMs += performance.now() - t0;
      prof.atlasCmds += g.commandBuffer.length;
    }
  });

  list.forEach((g, i) => {
    const p = placed[i]!;
    if (p.key !== '__MISSING') {
      const img = p.frame ? scene.add.image(p.x, p.y, p.key, p.frame) : scene.add.image(p.x, p.y, p.key);
      img.setOrigin(0, 0).setScale(1 / p.scale).setDepth(p.depth).setAlpha(p.alpha).setBlendMode(p.blend);
    }
    if (g.active) g.destroy();
  });
  CACHE.set(cacheKey, placed);
  if (import.meta.env.DEV) (window as unknown as { __doitBake?: object }).__doitBake = prof;
}
