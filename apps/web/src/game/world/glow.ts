import Phaser from 'phaser';

const KEY = 'soft-glow';

/** 가장자리로 갈수록 부드럽게 사라지는 원형 빛 텍스처 (한 번만 만든다) */
function ensureTexture(scene: Phaser.Scene) {
  if (scene.textures.exists(KEY)) return;
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const x = c.getContext('2d')!;
  const g = x.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  // 가우시안에 가까운 감쇠: 중심은 밝고 테두리는 티 없이 0
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    g.addColorStop(t, `rgba(255,255,255,${Math.exp(-t * t * 4.5) * (1 - t)})`);
  }
  x.fillStyle = g;
  x.fillRect(0, 0, size, size);
  scene.textures.addCanvas(KEY, c);
}

/**
 * 더하기 합성 빛 레이어. 원·타원은 부드러운 텍스처 이미지로, 다각형(창빛 등)은 그래픽으로 그린다.
 * 예전 Graphics 의 fillStyle().fillCircle() 사용법을 그대로 쓸 수 있게 맞췄다.
 */
export class GlowLayer {
  readonly g: Phaser.GameObjects.Graphics;
  private color = 0xffffff;
  private alpha = 1;
  private images: Phaser.GameObjects.Image[] = [];

  constructor(
    private scene: Phaser.Scene,
    private depth: number,
  ) {
    ensureTexture(scene);
    this.g = scene.add.graphics().setDepth(depth).setBlendMode(Phaser.BlendModes.ADD);
  }

  fillStyle(color: number, alpha = 1) {
    this.color = color;
    this.alpha = alpha;
    return this;
  }

  /** 반지름 r 정도로 보이게 (부드러운 가장자리까지 포함해서 조금 크게 깐다) */
  fillCircle(x: number, y: number, r: number) {
    return this.fillEllipse(x, y, r * 2, r * 2);
  }

  fillEllipse(x: number, y: number, w: number, h: number) {
    const img = this.scene.add
      .image(x, y, KEY)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(this.color)
      // 겹친 고리 대신 하나로: 알파를 조금 키워 비슷한 밝기를 유지
      .setAlpha(Math.min(1, this.alpha * 1.1))
      .setDisplaySize(w * 1.6, h * 1.6)
      .setDepth(this.depth);
    this.images.push(img);
    return this;
  }

  setAlpha(a: number) {
    this.g.setAlpha(a);
    for (const i of this.images) i.setAlpha(a);
    return this;
  }
}
