import Phaser from 'phaser';

/**
 * 정적인 그래픽을 텍스처로 한 번 구워 둔다.
 * Phaser Graphics 는 매 프레임 명령을 다시 실행(삼각형 분할 포함)해서, 수만 개 명령이면 CPU 병목이 된다.
 * 구운 뒤에는 이미지 한 장이라 그리기 비용이 거의 없다.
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

/** 씬의 정적 그래픽을 전부 RenderTexture 로 바꾼다 */
export function bakeStatic(scene: Phaser.Scene, quality = Math.min(2, (window.devicePixelRatio || 1) * 1.25)) {
  const list = scene.children.list.slice() as Phaser.GameObjects.GameObject[];
  let baked = 0;
  for (const o of list) {
    if (!(o instanceof Phaser.GameObjects.Graphics) || !STATIC.has(o)) continue;
    const b = BOUNDS.get(o);
    if (!b) {
      o.destroy();
      continue;
    }
    const pad = 2;
    const w = b.maxX - b.minX + pad * 2;
    const h = b.maxY - b.minY + pad * 2;
    // 큰 것(바닥·벽)은 텍스처 한계를 넘지 않게 배율을 낮춘다
    const S = Math.min(quality, MAX_TEX / w, MAX_TEX / h);
    const rt = scene.add.renderTexture(b.minX - pad, b.minY - pad, Math.ceil(w * S), Math.ceil(h * S));
    rt.setOrigin(0, 0).setScale(1 / S).setDepth(o.depth).setAlpha(o.alpha).setBlendMode(o.blendMode);
    o.setScale(S);
    rt.draw(o, -(b.minX - pad) * S, -(b.minY - pad) * S);
    o.destroy();
    baked++;
  }
  return baked;
}
