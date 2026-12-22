import Phaser from 'phaser';
import { equippedItems, type Appearance, type Equipped, type ItemDef } from '@doit/shared';
import { UNIT, depthOf, fillPolys, project } from '../iso';
import { AVATAR_HEIGHT, avatarPolys, type Facing, type Pose } from './model';
import type { Bubble } from '../../multiplayer/presence';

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
  private items: ItemDef[] = [];

  constructor(scene: Phaser.Scene, private appearance: Appearance, name: string, equipped?: Equipped) {
    super(scene, 0, 0);
    const shadow = scene.add.container(0, 0, [scene.add.ellipse(0, 1, 30, 15, 0x000000, 0.1), scene.add.ellipse(0, 1, 20, 10, 0x000000, 0.16)]);
    this.body_ = scene.add.graphics();
    this.nameText = scene.add.text(0, -AVATAR_HEIGHT - 12, name, TEXT_STYLE).setOrigin(0.5);
    this.bubble = scene.add
      .text(0, -AVATAR_HEIGHT - 28, '', { ...TEXT_STYLE, fontSize: '10px', color: '#f6ead8', backgroundColor: '#1a1429e0', padding: { x: 5, y: 3 }, strokeThickness: 0 })
      .setOrigin(0.5)
      .setVisible(false);
    this.add([shadow, this.body_, this.nameText, this.bubble]);
    scene.add.existing(this);
    this.items = equippedItems(equipped);
    this.redraw();
  }

  setLook(appearance: Appearance, name?: string, equipped?: Equipped) {
    this.appearance = appearance;
    this.items = equippedItems(equipped);
    if (name !== undefined) this.nameText.setText(name);
    this.drawnKey = '';
    this.redraw();
  }

  private bubbleData: Bubble | null = null;
  private hovered = false;

  setBubble(b: Bubble | null) {
    this.bubbleData = b;
    this.renderBubble();
  }

  private renderBubble() {
    const b = this.bubbleData;
    this.bubble.setVisible(!!b);
    if (b) this.bubble.setText(this.hovered && b.detail ? b.detail : b.text);
    // 마우스를 올린 캐릭터는 맨 앞으로
    this.bubble.setDepth(this.hovered ? 1 : 0);
  }

  /** 마우스를 올리면 말풍선을 자세히 보여준다 */
  enableHover() {
    this.setSize(26, AVATAR_HEIGHT + 10);
    this.setInteractive(new Phaser.Geom.Rectangle(-13, -AVATAR_HEIGHT - 6, 26, AVATAR_HEIGHT + 10), Phaser.Geom.Rectangle.Contains);
    this.on('pointerover', () => {
      this.hovered = true;
      this.renderBubble();
    });
    this.on('pointerout', () => {
      this.hovered = false;
      this.renderBubble();
    });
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
    if (this.pose !== 'walk' && this.pose !== 'work') return;
    this.frameTime += delta;
    if (this.frameTime > (this.pose === 'work' ? 240 + Math.random() * 200 : 180)) {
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
    fillPolys(this.body_, avatarPolys(this.appearance, this.facing, this.pose, this.frame, this.items));
    const lift = this.pose === 'sit' || this.pose === 'work' ? 18 : 0;
    this.nameText.setY(-AVATAR_HEIGHT - 12 + lift);
    this.bubble.setY(-AVATAR_HEIGHT - 28 + lift);
  }
}

/** 이동 벡터(타일 축) → 바라보는 방향 */
export function facingFromDelta(dc: number, dr: number, fallback: Facing): Facing {
  if (Math.abs(dc) < 1e-6 && Math.abs(dr) < 1e-6) return fallback;
  if (Math.abs(dc) >= Math.abs(dr)) return dc > 0 ? 'pc' : 'nc';
  return dr > 0 ? 'pr' : 'nr';
}
