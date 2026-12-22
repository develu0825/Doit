import Phaser from 'phaser';
import type { Appearance } from '@doit/shared';
import { UNIT, depthOf, fillPolys, project } from '../iso';
import { AVATAR_HEIGHT, avatarPolys, type Facing, type Pose } from './model';

const TEXT_STYLE: Phaser.Types.GameObjects.Text.TextStyle = {
  fontFamily: 'Galmuri11, sans-serif',
  fontSize: '11px',
  color: '#ffffff',
  stroke: '#1a1426',
  strokeThickness: 3,
  resolution: 2,
};

/** 월드 위의 복셀 캐릭터 (그림 + 그림자 + 이름표 + 말풍선) */
export class AvatarSprite extends Phaser.GameObjects.Container {
  col = 0;
  row = 0;
  facing: Facing = 'pr';
  pose: Pose = 'stand';
  private frame = 0;
  private frameTime = 0;
  private body_: Phaser.GameObjects.Graphics;
  private nameText: Phaser.GameObjects.Text;
  private bubble: Phaser.GameObjects.Text;
  private drawnKey = '';

  constructor(scene: Phaser.Scene, private appearance: Appearance, name: string) {
    super(scene, 0, 0);
    const shadow = scene.add.ellipse(0, 0, 22, 11, 0x000000, 0.25);
    this.body_ = scene.add.graphics();
    this.nameText = scene.add.text(0, -AVATAR_HEIGHT - 12, name, TEXT_STYLE).setOrigin(0.5);
    this.bubble = scene.add
      .text(0, -AVATAR_HEIGHT - 30, '', { ...TEXT_STYLE, backgroundColor: '#2a1f3dcc', padding: { x: 5, y: 3 }, strokeThickness: 0 })
      .setOrigin(0.5)
      .setVisible(false);
    this.add([shadow, this.body_, this.nameText, this.bubble]);
    scene.add.existing(this);
    this.redraw();
  }

  setLook(appearance: Appearance, name?: string) {
    this.appearance = appearance;
    if (name !== undefined) this.nameText.setText(name);
    this.drawnKey = '';
    this.redraw();
  }

  setBubble(text: string | null) {
    this.bubble.setVisible(!!text);
    if (text) this.bubble.setText(text);
  }

  setTilePos(col: number, row: number) {
    this.col = col;
    this.row = row;
    const p = project(col * UNIT, row * UNIT);
    this.setPosition(p.x, p.y);
    this.setDepth(depthOf(col, row));
  }

  setPose(pose: Pose, facing: Facing = this.facing) {
    if (pose !== this.pose) this.frame = 0;
    this.pose = pose;
    this.facing = facing;
    this.redraw();
  }

  tick(delta: number) {
    if (this.pose !== 'walk') return;
    this.frameTime += delta;
    if (this.frameTime > 130) {
      this.frameTime = 0;
      this.frame = (this.frame + 1) % 4;
      this.redraw();
    }
  }

  private redraw() {
    const key = `${this.pose}|${this.facing}|${this.frame}`;
    if (key === this.drawnKey) return;
    this.drawnKey = key;
    this.body_.clear();
    fillPolys(this.body_, avatarPolys(this.appearance, this.facing, this.pose, this.frame));
    const lift = this.pose === 'sit' ? 18 : 0;
    this.nameText.setY(-AVATAR_HEIGHT - 12 + lift);
    this.bubble.setY(-AVATAR_HEIGHT - 30 + lift);
  }
}

/** 이동 벡터(타일 축) → 바라보는 방향 */
export function facingFromDelta(dc: number, dr: number, fallback: Facing): Facing {
  if (Math.abs(dc) < 1e-6 && Math.abs(dr) < 1e-6) return fallback;
  if (Math.abs(dc) >= Math.abs(dr)) return dc > 0 ? 'pc' : 'nc';
  return dr > 0 ? 'pr' : 'nr';
}
