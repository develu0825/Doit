import Phaser from 'phaser';
import { UNIT, depthOf, fillPolys, project } from './iso';
import { quantizeAngle } from './avatar/model';
import { catPolys, type CatKind, type CatPose } from './avatar/cat';
import type { CafeMap } from './world/cafe';

/** 고양이가 돌아다니는 범위 (층별). 자리·막힌 칸은 빼고 고른다 */
export interface CatDef {
  id: string;
  kind: CatKind;
  name: string;
  floor: 1 | 2;
  area: { c0: number; r0: number; c1: number; r1: number };
}

export const CATS: CatDef[] = [
  { id: 'cat-calico', kind: 'calico', name: '치즈', floor: 1, area: { c0: 11, r0: 2, c1: 16, r1: 4 } },
  { id: 'cat-ragdoll', kind: 'ragdoll', name: '구름', floor: 2, area: { c0: 9, r0: 7, c1: 15, r1: 8 } },
  { id: 'cat-tabby', kind: 'tabby', name: '고등어', floor: 2, area: { c0: 1, r0: 8, c1: 5, r1: 10 } },
];

/** 한 구간 길이: 이 사이에 한 번 걸어가고 나머지는 앉거나 존다 */
const SEG_MS = 24_000;
const SPEED = 1.1; // 칸/초 (사람보다 느릿느릿)

const hash = (a: number, b: number) => {
  const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const idSeed = (id: string) => [...id].reduce((a, ch) => a * 31 + ch.charCodeAt(0), 7) % 1000;

/**
 * 카페 고양이. 위치는 시각으로만 정해져서(서버 없이) 모든 사람 화면에서 같은 곳에 있다.
 * 구간마다 범위 안 빈칸 하나를 골라 걸어가고, 도착하면 앉거나 식빵 자세로 존다.
 */
export class CatSprite extends Phaser.GameObjects.Container {
  private body_: Phaser.GameObjects.Graphics;
  private label: Phaser.GameObjects.Text;
  private spots: { col: number; row: number }[];
  private seed: number;
  private drawnKey = '';
  col = 0;
  row = 0;

  constructor(
    scene: Phaser.Scene,
    private def: CatDef,
    map: CafeMap,
  ) {
    super(scene, 0, 0);
    const seatTiles = new Set(map.seats.map((s) => `${s.col},${s.row}`));
    this.spots = [];
    for (let r = def.area.r0; r <= def.area.r1; r++)
      for (let c = def.area.c0; c <= def.area.c1; c++)
        if (map.blocked[r]?.[c] === false && !seatTiles.has(`${c},${r}`)) this.spots.push({ col: c + 0.5, row: r + 0.5 });
    this.seed = idSeed(def.id);
    const shadow = scene.add.ellipse(0, 1, 24, 11, 0x000000, 0.14);
    // 실제 비율보다 조금 크게 그려야 카페 전체 화면에서 알아볼 수 있다
    this.body_ = scene.add.graphics().setScale(1.4);
    this.label = scene.add
      .text(0, -40, def.name, { fontFamily: 'Galmuri11, sans-serif', fontSize: '10px', color: '#f6ead8', stroke: '#1a120d', strokeThickness: 3, resolution: 2 })
      .setOrigin(0.5)
      .setVisible(false);
    this.add([shadow, this.body_, this.label]);
    scene.add.existing(this);
    // 마우스를 올리면 이름
    this.setSize(30, 30).setInteractive(new Phaser.Geom.Rectangle(-15, -28, 30, 30), Phaser.Geom.Rectangle.Contains);
    this.on('pointerover', () => this.label.setVisible(true));
    this.on('pointerout', () => this.label.setVisible(false));
    this.update(Date.now());
  }

  private spot(k: number) {
    return this.spots[Math.floor(hash(this.seed, k) * this.spots.length)] ?? { col: 0.5, row: 0.5 };
  }

  update(now: number) {
    if (!this.spots.length) return;
    const k = Math.floor(now / SEG_MS);
    const from = this.spot(k - 1);
    const to = this.spot(k);
    const dist = Math.hypot(to.col - from.col, to.row - from.row);
    const walkMs = (dist / SPEED) * 1000;
    // 구간 시작을 고양이마다 조금씩 어긋나게 (셋이 동시에 일어나지 않게)
    const e = (now - k * SEG_MS + this.seed * 37) % SEG_MS;
    let pose: CatPose;
    let angle: number;
    if (e < walkMs && dist > 0.01) {
      const t = e / walkMs;
      this.col = from.col + (to.col - from.col) * t;
      this.row = from.row + (to.row - from.row) * t;
      pose = 'walk';
      angle = Math.atan2(to.row - from.row, to.col - from.col);
    } else {
      this.col = to.col;
      this.row = to.row;
      pose = hash(this.seed + 3, k) < 0.45 ? 'sit' : 'loaf';
      // 앉으면 카메라 쪽(사람들 쪽)을 보는 편
      angle = hash(this.seed + 5, k) < 0.6 ? Math.PI / 4 : hash(this.seed + 7, k) * Math.PI * 2;
    }
    const frame = pose === 'walk' ? Math.floor(now / 160) % 4 : 0;
    const key = `${pose}|${quantizeAngle(angle).toFixed(2)}|${frame}`;
    if (key !== this.drawnKey) {
      this.drawnKey = key;
      this.body_.clear();
      fillPolys(this.body_, catPolys(this.def.kind, quantizeAngle(angle), pose, frame));
    }
    const p = project(this.col * UNIT, this.row * UNIT);
    this.setPosition(p.x, p.y);
    this.setDepth(depthOf(this.col, this.row) + 1);
  }
}
