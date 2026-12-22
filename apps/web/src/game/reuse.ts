import Phaser from 'phaser';

/**
 * 씬을 다시 만들 때(층 이동 등) 캔버스와 텍스처를 버리고 새로 만들면
 * 새 GPU 텍스처 할당과 업로드 때문에 화면이 0.1초 넘게 멈춘다. 크기가 같으면 그대로 다시 쓴다.
 */
const canvases = new Map<string, HTMLCanvasElement>();

export function reuseCanvas(key: string, w: number, h: number): HTMLCanvasElement {
  let c = canvases.get(key);
  if (!c || c.width !== w || c.height !== h) {
    c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    canvases.set(key, c);
  }
  return c;
}

export function reuseCanvasTexture(scene: Phaser.Scene, key: string, w: number, h: number): Phaser.Textures.CanvasTexture {
  if (scene.textures.exists(key)) {
    const t = scene.textures.get(key);
    if (t instanceof Phaser.Textures.CanvasTexture && t.width === w && t.height === h) return t;
    scene.textures.remove(key);
  }
  return scene.textures.createCanvas(key, w, h)!;
}
