import Phaser from 'phaser';
import { TILE_H, TILE_W, screenToTile, tileToScreen } from './iso';

const MAP_COLS = 12;
const MAP_ROWS = 10;
const MOVE_SPEED = 3; // 타일/초

/**
 * M0 플레이스홀더 교실: 에셋 없이 Graphics로 아이소 바닥, 책상, 아바타를 그린다.
 * M3에서 Tiled 맵과 스프라이트로 교체한다.
 */
export class RoomScene extends Phaser.Scene {
  private avatar!: Phaser.GameObjects.Container;
  private pos = { col: 2, row: 2 };
  private target: { col: number; row: number } | null = null;

  constructor() {
    super('Room');
  }

  create() {
    this.cameras.main.setBackgroundColor('#1e1b2e');
    this.cameras.main.centerOn(0, tileToScreen(MAP_COLS / 2, MAP_ROWS / 2).y);

    this.drawFloor();
    for (const [c, r] of [[4, 3], [6, 3], [8, 3], [4, 6], [6, 6], [8, 6]] as const) {
      this.drawDesk(c, r);
    }
    this.avatar = this.makeAvatar();
    this.placeAvatar();

    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      const t = screenToTile(p.worldX, p.worldY);
      const col = Phaser.Math.Clamp(Math.floor(t.col), 0, MAP_COLS - 1) + 0.5;
      const row = Phaser.Math.Clamp(Math.floor(t.row), 0, MAP_ROWS - 1) + 0.5;
      this.target = { col, row };
    });

    this.scale.on('resize', () => {
      this.cameras.main.centerOn(0, tileToScreen(MAP_COLS / 2, MAP_ROWS / 2).y);
    });
  }

  update(_time: number, delta: number) {
    if (!this.target) return;
    const dc = this.target.col - this.pos.col;
    const dr = this.target.row - this.pos.row;
    const dist = Math.hypot(dc, dr);
    const step = (MOVE_SPEED * delta) / 1000;
    if (dist <= step) {
      this.pos = { ...this.target };
      this.target = null;
    } else {
      this.pos.col += (dc / dist) * step;
      this.pos.row += (dr / dist) * step;
    }
    this.placeAvatar();
  }

  private placeAvatar() {
    const { x, y } = tileToScreen(this.pos.col, this.pos.row);
    this.avatar.setPosition(x, y);
    this.avatar.setDepth(y);
  }

  private drawFloor() {
    const g = this.add.graphics().setDepth(-10000);
    for (let r = 0; r < MAP_ROWS; r++) {
      for (let c = 0; c < MAP_COLS; c++) {
        const { x, y } = tileToScreen(c, r);
        g.fillStyle((c + r) % 2 === 0 ? 0x3b3456 : 0x342e4d);
        g.lineStyle(1, 0x4a4269, 1);
        const pts = [
          new Phaser.Math.Vector2(x, y),
          new Phaser.Math.Vector2(x + TILE_W / 2, y + TILE_H / 2),
          new Phaser.Math.Vector2(x, y + TILE_H),
          new Phaser.Math.Vector2(x - TILE_W / 2, y + TILE_H / 2),
        ];
        g.fillPoints(pts, true);
        g.strokePoints(pts, true);
      }
    }
  }

  private drawDesk(col: number, row: number) {
    const { x, y } = tileToScreen(col + 0.5, row + 0.5);
    const h = 14;
    const g = this.add.graphics();
    const top = [
      [0, -TILE_H / 2 - h], [TILE_W / 2.6, -h], [0, TILE_H / 2 - h], [-TILE_W / 2.6, -h],
    ].map(([px, py]) => new Phaser.Math.Vector2(px, py));
    g.fillStyle(0x8a6a4a).fillPoints(top, true);
    g.fillStyle(0x6b4f35).fillPoints(
      [top[3]!, top[2]!, new Phaser.Math.Vector2(0, TILE_H / 2), new Phaser.Math.Vector2(-TILE_W / 2.6, 0)],
      true,
    );
    g.fillStyle(0x56402b).fillPoints(
      [top[2]!, top[1]!, new Phaser.Math.Vector2(TILE_W / 2.6, 0), new Phaser.Math.Vector2(0, TILE_H / 2)],
      true,
    );
    g.setPosition(x, y).setDepth(y);
  }

  private makeAvatar() {
    const shadow = this.add.ellipse(0, 0, 26, 12, 0x000000, 0.3);
    const body = this.add.rectangle(0, -16, 18, 22, 0x8b7cf6).setStrokeStyle(2, 0x2a2440);
    const head = this.add.circle(0, -34, 10, 0xffd9b3).setStrokeStyle(2, 0x2a2440);
    const label = this.add
      .text(0, -56, '나', { fontSize: '12px', color: '#ffffff', fontFamily: 'sans-serif' })
      .setOrigin(0.5);
    return this.add.container(0, 0, [shadow, body, head, label]);
  }
}
