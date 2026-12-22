import Phaser from 'phaser';
import { UNIT, depthOf, fillPolys, project } from './iso';
import { quantizeAngle } from './avatar/model';
import { catPolys, type CatKind, type CatPose } from './avatar/cat';
import { findPath } from './path';
import type { CafeMap } from './world/cafe';
import { STEP_HEIGHT } from './world/types';

/** 고양이가 평소에 돌아다니는 범위 (층별). 자리·막힌 칸은 빼고 고른다 */
export interface CatDef {
  id: string;
  kind: CatKind;
  name: string;
  floor: 1 | 2;
  area: { c0: number; r0: number; c1: number; r1: number };
}

export const CATS: CatDef[] = [
  { id: 'cat-calico', kind: 'calico', name: '치즈', floor: 1, area: { c0: 11, r0: 2, c1: 16, r1: 4 } },
  // 2층 둘은 같은 구역(긴 책상 앞 ~ 소파 앞)을 함께 쓴다
  { id: 'cat-ragdoll', kind: 'ragdoll', name: '구름', floor: 2, area: { c0: 1, r0: 7, c1: 15, r1: 8 } },
  { id: 'cat-tabby', kind: 'tabby', name: '고등어', floor: 2, area: { c0: 1, r0: 7, c1: 15, r1: 8 } },
];

/** 2층 짝: 한 마리는 꼭 자고 한 마리는 꼭 깨어 있다. 이 시간마다 누가 잘지 다시 정한다 (모두 같은 시각 기준) */
const PAIR = ['cat-ragdoll', 'cat-tabby'];
const ROLE_MS = 20 * 60_000;
/** 한 구간: 이 사이에 한 번 어딘가로 걸어가고 나머지는 앉아 있는다 */
const SEG_MS = 24_000;
const SPEED = 1.1; // 칸/초 (사람보다 느릿느릿)
/** 깨어 있는 애가 한 구간에 자는 사람 옆으로 갈 확률 */
const VISIT_P = 0.4;

const hash = (a: number, b: number) => {
  const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const idSeed = (id: string) => [...id].reduce((a, ch) => a * 31 + ch.charCodeAt(0), 7) % 1000;

type Pt = { col: number; row: number };
/** 지금 이 층에서 자고 있는 사람들 (씬이 넘겨준다) */
export type SleepersFn = () => (Pt & { id: string })[];

/**
 * 카페 고양이. 구간(24초)마다 목적지를 하나 골라 길찾기로 걸어가고, 도착하면 앉는다.
 * - 2층 짝: 한 마리는 정해진 자리에서 내내 자고(식빵 자세), 다른 한 마리는 놀다가
 *   가끔 자고 있는 사람 옆에 가서 앉아 바라본다.
 * - 1층 애는 카운터 앞을 오가며 앉거나 존다.
 */
export class CatSprite extends Phaser.GameObjects.Container {
  private body_: Phaser.GameObjects.Graphics;
  private label: Phaser.GameObjects.Text;
  private spots: Pt[];
  private seed: number;
  private drawnKey = '';
  private seg = -1;
  private path: Pt[] = [];
  private lookAt: Pt | null = null;
  private lastNow = 0;
  private restPose: CatPose = 'sit';
  private restAngle = Math.PI / 4;
  private heading = 0;
  col = 0;
  row = 0;

  constructor(
    scene: Phaser.Scene,
    private def: CatDef,
    private map: CafeMap,
    private sleepers: SleepersFn,
  ) {
    super(scene, 0, 0);
    const seatTiles = new Set(map.seats.map((s) => `${s.col},${s.row}`));
    this.spots = [];
    for (let r = def.area.r0; r <= def.area.r1; r++)
      for (let c = def.area.c0; c <= def.area.c1; c++)
        if (map.blocked[r]?.[c] === false && !seatTiles.has(`${c},${r}`) && !this.hiddenAt(c, r)) this.spots.push({ col: c + 0.5, row: r + 0.5 });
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
    // 처음엔 이번 구간 목적지에 이미 와 있는 것으로 시작한다
    const now = Date.now();
    const start = this.spot(Math.floor(now / SEG_MS));
    this.col = start.col;
    this.row = start.row;
    this.update(now);
  }

  private spot(k: number): Pt {
    return this.spots[Math.floor(hash(this.seed, k) * this.spots.length)] ?? { col: 0.5, row: 0.5 };
  }

  private static sleeperAt(now: number) {
    return PAIR[hash(911, Math.floor(now / ROLE_MS)) < 0.5 ? 0 : 1]!;
  }

  /** 짝 중 자는 애의 자리: 시간대마다 하나 */
  private bedAt(now: number): Pt {
    return this.spots[Math.floor(hash(777, Math.floor(now / ROLE_MS)) * this.spots.length)] ?? { col: 0.5, row: 0.5 };
  }

  private isFloorFree(c: number, r: number) {
    return this.map.blocked[r]?.[c] === false && !this.map.seats.some((s) => s.col === c && s.row === r) && !this.hiddenAt(c, r);
  }

  /**
   * 카메라 쪽(+col, +row, 대각선) 칸에 가구·화분 같은 막힌 물건이 있으면 그 뒤에 가려진다.
   * 고양이는 작아서 거의 다 가려지니 이런 칸에는 앉거나 자지 않는다 (지나가는 건 괜찮음)
   */
  private hiddenAt(c: number, r: number) {
    const b = this.map.blocked;
    return b[r]?.[c + 1] === true || b[r + 1]?.[c] === true || b[r + 1]?.[c + 1] === true;
  }

  /** 이번 구간 목적지: 가끔은 자는 사람 바로 옆 빈 바닥, 아니면 구역 안 아무 곳 (자는 고양이 자리는 피함) */
  private pickTarget(k: number, now: number): { to: Pt; lookAt: Pt | null } {
    const sleepers = this.sleepers();
    if (sleepers.length && hash(this.seed + 11, k) < VISIT_P) {
      const who = [...sleepers].sort((a, b) => a.id.localeCompare(b.id))[Math.floor(hash(this.seed + 17, k) * sleepers.length)]!;
      const c0 = Math.floor(who.col);
      const r0 = Math.floor(who.row);
      const near: Pt[] = [];
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) if ((dc || dr) && this.isFloorFree(c0 + dc, r0 + dr)) near.push({ col: c0 + dc + 0.5, row: r0 + dr + 0.5 });
      if (near.length) return { to: near[Math.floor(hash(this.seed + 13, k) * near.length)]!, lookAt: { col: who.col, row: who.row } };
    }
    const bed = PAIR.includes(this.def.id) ? this.bedAt(now) : null;
    let p = this.spot(k);
    if (bed && p.col === bed.col && p.row === bed.row) p = this.spot(k + 1000);
    return { to: p, lookAt: null };
  }

  update(now: number) {
    if (!this.spots.length) return;
    const dt = this.lastNow ? Math.min(0.1, (now - this.lastNow) / 1000) : 0;
    this.lastNow = now;

    // 2층 짝 중 자는 차례: 정해진 자리에서 내내 식빵 자세로 잔다
    if (PAIR.includes(this.def.id) && CatSprite.sleeperAt(now) === this.def.id) {
      const bed = this.bedAt(now);
      this.col = bed.col;
      this.row = bed.row;
      this.path = [];
      this.seg = -1;
      this.draw('loaf', hash(this.seed + 21, Math.floor(now / ROLE_MS)) * Math.PI * 2, 0);
      return;
    }

    // 새 구간이 되면 목적지를 정하고 길을 찾는다 (구간 시작은 고양이마다 조금씩 어긋나게)
    const k = Math.floor((now + this.seed * 37) / SEG_MS);
    if (k !== this.seg) {
      this.seg = k;
      const { to, lookAt } = this.pickTarget(k, now);
      this.lookAt = lookAt;
      const tiles = findPath(this.map.blocked, { col: Math.floor(this.col), row: Math.floor(this.row) }, { col: Math.floor(to.col), row: Math.floor(to.row) }, 3000, this.map.heights, STEP_HEIGHT);
      this.path = tiles ? tiles.map((t) => ({ col: t.col + 0.5, row: t.row + 0.5 })) : [];
      if (this.path.length) this.path[this.path.length - 1] = to;
      this.restPose = PAIR.includes(this.def.id) || lookAt || hash(this.seed + 3, k) < 0.45 ? 'sit' : 'loaf';
      this.restAngle = hash(this.seed + 5, k) < 0.6 ? Math.PI / 4 : hash(this.seed + 7, k) * Math.PI * 2;
    }

    if (this.path.length) {
      // 길을 따라 걷는다
      let step = SPEED * dt;
      while (step > 0 && this.path.length) {
        const next = this.path[0]!;
        const dc = next.col - this.col;
        const dr = next.row - this.row;
        const d = Math.hypot(dc, dr);
        if (d > 1e-4) this.heading = Math.atan2(dr, dc);
        if (d <= step) {
          this.col = next.col;
          this.row = next.row;
          this.path.shift();
          step -= d;
        } else {
          this.col += (dc / d) * step;
          this.row += (dr / d) * step;
          step = 0;
        }
      }
      this.draw('walk', this.heading, Math.floor(now / 160) % 4);
      return;
    }
    // 도착: 자는 사람 옆이면 그쪽을 보고 앉는다
    const angle = this.lookAt ? Math.atan2(this.lookAt.row - this.row, this.lookAt.col - this.col) : this.restAngle;
    this.draw(this.lookAt ? 'sit' : this.restPose, angle, 0);
  }

  private draw(pose: CatPose, angle: number, frame: number) {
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
