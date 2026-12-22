import Phaser from 'phaser';
import { UNIT, boxPolys, depthOf, fillPolys, project, type Poly } from './iso';
import type { CafeMap, Furniture } from './world/cafe';

/**
 * 1층 진열장 위 어항의 물고기 (어항 자체는 renderCafe 가 텍스처로 구워 둔다).
 * 어항 크기는 renderCafe 의 `case 'shelf'` → aquariumSlice 와 같아야 한다.
 *
 * 앞뒤 정렬: 어항이 칸마다 잘려 depthOf(c + 0.5, row + 0.5) 로 그려지므로,
 * 물고기·거품·먹이도 칸별 레이어 (같은 깊이 + 1) 에 나눠 그린다.
 * 두 칸에 걸친 물고기는 오른쪽 칸 레이어에 그려서 옆 칸 어항 뒷판에 잘리지 않게 한다.
 * 어항 앞(row 1 이상)에 선 사람은 깊이가 최소 +100 이라 늘 물고기 위에 그려진다.
 */

const U = UNIT;
/** 물 색: 물고기 색을 이쪽으로 조금 섞어서 물속에 있는 것처럼 */
const WATER = 0x8fd6e6;
/** 먹이: 반응(먹이가 가라앉고 물고기가 몰려듦)으로 치는 시간과 다시 줄 수 있기까지 (방 전체 공통) */
export const FEED_BUSY_MS = 3000;
export const FEED_COOLDOWN_MS = 5000;

interface Kind {
  body: number;
  tail: number;
  /** 몸 뒤쪽 절반 색 (네온테트라) */
  rear?: number;
  /** 등 무늬 (홍백) */
  patch?: number;
  len: number;
  h: number;
  speed: number;
}

const ORANGE: Kind = { body: 0xf08a2c, tail: 0xf7b860, len: 7, h: 3.6, speed: 6 };
const TANG: Kind = { body: 0x2f6fd6, tail: 0xf2d03a, len: 6.6, h: 4, speed: 7 };
const KOI: Kind = { body: 0xf2ede4, tail: 0xd8402f, patch: 0xd8402f, len: 7.4, h: 3.6, speed: 5 };
const TETRA: Kind = { body: 0x48c4f0, tail: 0xc9e8f2, rear: 0xe0403a, len: 4.2, h: 2, speed: 9.5 };

interface Fish {
  k: Kind;
  x: number;
  y: number;
  z: number;
  dir: 1 | -1;
  ty: number;
  tz: number;
  retargetAt: number;
  phase: number;
  /** 방향을 막 바꾼 시각 (몸이 잠깐 짧아 보이게) */
  turnAt: number;
}
interface Flake {
  x: number;
  y: number;
  z: number;
  born: number;
  c: number;
}
interface Bubble {
  x: number;
  y: number;
  z: number;
  v: number;
  ph: number;
}

const mix = (a: number, b: number, t: number) => {
  const ch = (s: number) => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
};
const rand = (a: number, b: number) => a + Math.random() * (b - a);

export class Aquarium {
  private layers: Phaser.GameObjects.Graphics[] = [];
  private fish: Fish[] = [];
  private flakes: Flake[] = [];
  private bubbles: Bubble[] = [];
  private t = 0;
  private nextBubble = 0;
  private excitedUntil = 0;
  /** 어항 안쪽 (월드 유닛) */
  private x0: number;
  private x1: number;
  private y0: number;
  private y1: number;
  private zBed: number;
  private zSurf: number;
  /** 물고기가 헤엄치는 높이 범위: 위로 너무 올라가면 앞 유리 윗테두리와 겹쳐 보인다 */
  private zMin: number;
  private zMax: number;
  /** 클릭 영역 (어항 실루엣) */
  readonly hit: Phaser.GameObjects.Graphics;

  constructor(
    private scene: Phaser.Scene,
    private shelf: Furniture,
  ) {
    // renderCafe: x0 = col*U + 3, x1 = (col+w)*U - 3, y 3~16, z 28~58, 모래 3, 수면은 꼭대기 - 4
    const t = 28;
    const ox = shelf.col * U;
    const oy = shelf.row * U;
    this.x0 = ox + 3;
    this.x1 = (shelf.col + shelf.w) * U - 3;
    this.y0 = oy + 3;
    this.y1 = oy + 16;
    this.zBed = t + 3;
    this.zSurf = t + 30 - 4;
    this.zMin = t + 5;
    this.zMax = t + 20;

    for (let c = shelf.col; c < shelf.col + shelf.w; c++) this.layers.push(scene.add.graphics().setDepth(depthOf(c + 0.5, shelf.row + 0.5) + 1));

    const kinds = [ORANGE, TANG, KOI, ORANGE, TETRA, TETRA, TETRA];
    kinds.forEach((k, i) => {
      const tetra = k === TETRA;
      const z = tetra ? rand(this.zMin + 6, this.zMin + 10) : rand(this.zMin + 1, this.zMax - 1);
      const y = rand(this.y0 + 2.5, this.y1 - 3);
      this.fish.push({
        k,
        x: tetra ? rand(this.x0 + 40, this.x0 + 70) + i * 3 : rand(this.x0 + 10, this.x1 - 10),
        y,
        z,
        dir: Math.random() < 0.5 ? 1 : -1,
        ty: y,
        tz: z,
        retargetAt: 0,
        phase: Math.random() * 10,
        turnAt: -1,
      });
    });

    // 클릭 영역: 어항 상자 실루엣 (육각형)
    const P = (x: number, y: number, z: number) => project(x, y, z);
    const top = t + 31.6;
    const pts = [P(this.x0, this.y0, top), P(this.x1, this.y0, top), P(this.x1, this.y0, t), P(this.x1, this.y1, t), P(this.x0, this.y1, t), P(this.x0, this.y1, top)];
    // 진열장 맨 앞 칸 깊이보다 살짝 위 (어항 앞에 선 사람보다 위에 있어서, 그 사람을 눌러도 메뉴가 뜰 수 있음)
    this.hit = scene.add.graphics().setDepth(depthOf(shelf.col + shelf.w - 0.5, shelf.row + 0.5) + 2);
    this.hit.setInteractive({ hitArea: new Phaser.Geom.Polygon(pts), hitAreaCallback: Phaser.Geom.Polygon.Contains, useHandCursor: true });

    const tick = (_time: number, delta: number) => this.update(Math.min(100, delta) / 1000);
    scene.events.on(Phaser.Scenes.Events.UPDATE, tick);
    const cleanup = () => scene.events.off(Phaser.Scenes.Events.UPDATE, tick);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, cleanup);
    scene.events.once(Phaser.Scenes.Events.DESTROY, cleanup);
  }

  /** 1층 진열장(어항)이 있으면 만든다 */
  static create(scene: Phaser.Scene, map: CafeMap) {
    if (map.floor !== 1) return null;
    const shelf = map.furniture.find((f) => f.kind === 'shelf');
    return shelf ? new Aquarium(scene, shelf) : null;
  }

  /** 먹이 주기: 수면의 aroundX 근처에 먹이가 뿌려져 천천히 가라앉는다 (쿨타임은 방 전체 잠금이 맡는다) */
  feed(aroundX?: number) {
    const cx = Phaser.Math.Clamp(aroundX ?? (this.x0 + this.x1) / 2, this.x0 + 25, this.x1 - 25);
    for (let i = 0; i < 8; i++) {
      this.flakes.push({
        x: cx + rand(-22, 22),
        y: rand(this.y0 + 2, this.y1 - 2.5),
        z: this.zSurf - 1.5,
        born: this.t + i * 0.06,
        c: [0xc89a5a, 0xb0743e, 0xd9b27a][i % 3]!,
      });
    }
  }

  /** 월드 좌표가 어항 실루엣 안인가 (씬 클릭에서 직접 맞춰 본다) */
  contains(wx: number, wy: number) {
    const area = this.hit.input?.hitArea as Phaser.Geom.Polygon | undefined;
    return !!area && Phaser.Geom.Polygon.Contains(area, wx, wy);
  }

  /** 진열장 칸 범위와 앞 바닥 줄 (사람이 서서 밥을 주는 곳) */
  get front() {
    const s = this.shelf;
    return { c0: s.col, c1: s.col + s.w - 1, row: s.row + s.d };
  }

  /** 클릭한 화면(월드) x → 어항 안 x (앞뒤는 어항 가운데로 친다: sx = x - y) */
  tankX(wx: number) {
    return wx + (this.y0 + this.y1) / 2;
  }

  private frameN = 0;

  private update(dt: number) {
    this.t += dt;
    const t = this.t;
    const { x0, x1, y0, y1 } = this;

    // 먹이: 잠깐 떠 있다가 천천히 가라앉고, 바닥에 닿으면 몇 초 뒤 사라진다
    for (const f of this.flakes) {
      const age = t - f.born;
      if (age < 0.7) continue;
      if (f.z > this.zBed + 0.3) {
        f.z = Math.max(this.zBed + 0.3, f.z - 4.5 * dt);
        f.x += Math.sin(age * 2 + f.c) * 1.2 * dt;
      }
    }
    this.flakes = this.flakes.filter((f) => t - f.born < 14);
    if (this.flakes.length) this.excitedUntil = t + 2.5;
    const excited = t < this.excitedUntil;

    for (const f of this.fish) {
      const sp = f.k.speed * (excited ? 2.2 : 0.75 + 0.25 * Math.sin(t * 0.5 + f.phase));
      // 가장 가까운 (이미 가라앉기 시작한) 먹이로
      let food: Flake | null = null;
      let best = Infinity;
      for (const fl of this.flakes) {
        if (t - fl.born < 0.3) continue;
        const d = Math.abs(fl.x - f.x) + Math.abs(fl.z - f.z) * 2;
        if (d < best) {
          best = d;
          food = fl;
        }
      }
      if (food) {
        const dx = food.x - f.x;
        const want: 1 | -1 = dx >= 0 ? 1 : -1;
        if (want !== f.dir && Math.abs(dx) > 1.5) this.turn(f, want);
        f.x += Math.sign(dx) * Math.min(Math.abs(dx), sp * dt);
        f.ty = food.y;
        f.tz = Math.min(this.zMax, this.zMin + 6 + (f.y - y0) * 0.6, food.z);
        // 입이 먹이에 닿으면 꿀꺽
        if (Math.abs(dx) < 2.2 && Math.abs(food.y - f.y) < 2.2 && Math.abs(food.z - f.z) < 2.5) {
          this.flakes.splice(this.flakes.indexOf(food), 1);
          this.bubbles.push({ x: f.x + f.dir * f.k.len * 0.5, y: f.y, z: f.z + 1, v: 9, ph: 0 });
        }
      } else {
        f.x += f.dir * sp * dt;
        if (t > f.retargetAt) {
          f.retargetAt = t + rand(2, 5);
          f.ty = rand(y0 + 2.5, y1 - 3);
          f.tz = f.k === TETRA ? rand(this.zMin + 4, this.zMin + 12) : rand(this.zMin + 1, this.zMax - 1);
        }
      }
      // 유리에 닿으면 돌아선다 (가끔은 중간에서도)
      const half = f.k.len / 2 + 2.5;
      if (f.x > x1 - half - 1) {
        f.x = x1 - half - 1;
        if (f.dir > 0) this.turn(f, -1);
      } else if (f.x < x0 + half + 1) {
        f.x = x0 + half + 1;
        if (f.dir < 0) this.turn(f, 1);
      } else if (!food && Math.random() < dt * 0.04) this.turn(f, f.dir > 0 ? -1 : 1);
      const ease = Math.min(1, dt * (food ? 3.5 : 0.9));
      f.y += (f.ty - f.y) * ease;
      f.z += (f.tz - f.z) * ease;
      f.y = Phaser.Math.Clamp(f.y, y0 + 2, y1 - 2.5);
      // 뒤쪽(벽 쪽)일수록 화면에서 뚜껑 윗면과 겹쳐 보이므로 덜 올라가게 한다 (실제로도 뚜껑 밑이라 가려질 자리)
      f.z = Phaser.Math.Clamp(f.z, this.zMin, Math.min(this.zMax, this.zMin + 6 + (f.y - y0) * 0.6));
    }

    // 거품: 바닥이나 물고기 입에서 가끔 올라온다
    if (t > this.nextBubble) {
      this.nextBubble = t + rand(0.5, 1.4);
      const from = Math.random() < 0.5 ? this.fish[Math.floor(Math.random() * this.fish.length)] : null;
      if (from) this.bubbles.push({ x: from.x + from.dir * from.k.len * 0.5, y: from.y, z: from.z + 1, v: rand(9, 13), ph: Math.random() * 6 });
      else this.bubbles.push({ x: rand(x0 + 6, x1 - 6), y: rand(y0 + 2, y1 - 3), z: this.zBed + 1, v: rand(9, 13), ph: Math.random() * 6 });
    }
    for (const b of this.bubbles) {
      b.z += b.v * dt;
      b.ph += dt * 6;
    }
    this.bubbles = this.bubbles.filter((b) => b.z < this.zSurf - 0.5);

    // 물고기는 느리게 움직여서 두 프레임에 한 번만 다시 그려도 충분하다 (다각형 수십 개 재구성 절약)
    if ((this.frameN = (this.frameN + 1) % 2) === 0) this.draw();
  }

  private turn(f: Fish, dir: 1 | -1) {
    f.dir = dir;
    f.turnAt = this.t;
  }

  /** 오른쪽 끝이 들어 있는 칸 레이어 */
  private layerFor(xMax: number) {
    return this.layers[Phaser.Math.Clamp(Math.floor(xMax / U) - this.shelf.col, 0, this.layers.length - 1)]!;
  }

  private draw() {
    const per = new Map<Phaser.GameObjects.Graphics, Poly[]>();
    const push = (xMax: number, polys: Poly[]) => {
      const g = this.layerFor(xMax);
      const list = per.get(g);
      if (list) list.push(...polys);
      else per.set(g, polys);
    };
    // 뒤(y 작은 것) → 앞 순서
    const fish = [...this.fish].sort((a, b) => a.y - b.y);
    for (const f of fish) {
      const polys = this.fishPolys(f);
      push(f.x + f.k.len / 2 + 2.5, polys);
    }
    for (const fl of this.flakes) {
      if (this.t < fl.born) continue;
      push(fl.x + 1, boxPolys(fl.x - 0.7, fl.y - 0.7, fl.z, 1.4, 1.4, 0.6, fl.c));
    }
    for (const b of this.bubbles) {
      const x = b.x + Math.sin(b.ph) * 0.6;
      const s = b.z > this.zSurf - 8 ? 1.4 : 1.1;
      const [px, py] = [x - b.y, (x + b.y) / 2 - b.z];
      push(x + 1, [
        { color: 0xe8fbff, alpha: 0.55, pts: [[px - s, py], [px, py - s], [px + s, py], [px, py + s]] },
        { color: 0xffffff, alpha: 0.8, pts: [[px - s * 0.5, py - s * 0.6], [px, py - s * 0.9], [px + 0.1, py - s * 0.4]] },
      ]);
    }
    for (const g of this.layers) {
      g.clear();
      const list = per.get(g);
      if (list) fillPolys(g, list);
    }
  }

  /** 물고기 한 마리: 몸 + 꼬리 (+ 지느러미·무늬·눈). 물 색을 조금 섞는다 */
  private fishPolys(f: Fish): Poly[] {
    const k = f.k;
    const w = (c: number) => mix(c, WATER, 0.16);
    // 막 돌아섰으면 잠깐 몸이 짧아 보인다 (옆에서 본 회전)
    const ta = (this.t - f.turnAt) / 0.28;
    const squash = ta >= 0 && ta < 1 ? Math.max(0.3, Math.abs(Math.cos(ta * Math.PI))) : 1;
    const L = k.len * squash;
    const bob = Math.sin(this.t * 2.2 + f.phase) * 0.5;
    const flap = Math.sin(this.t * (f.k === TETRA ? 16 : 10) + f.phase) * 0.5;
    const z = f.z + bob;
    const D = k === TETRA ? 1.2 : 1.8;
    const y = f.y - D / 2;
    const xa = f.x - L / 2;
    const out: Poly[] = [];
    // 꼬리 (몸 뒤)
    const tl = 2.2 * squash;
    const th = k.h * 1.15;
    const tx = f.dir > 0 ? xa - tl : xa + L;
    out.push(...boxPolys(tx, f.y - 0.4, z - th / 2 + flap, tl, 0.8, th, w(k.tail)));
    // 몸
    if (k.rear) {
      const half = L / 2;
      const rearX = f.dir > 0 ? xa : xa + half;
      const frontX = f.dir > 0 ? xa + half : xa;
      out.push(...boxPolys(rearX, y, z - k.h / 2, half, D, k.h, w(k.rear)));
      out.push(...boxPolys(frontX, y, z - k.h / 2, half, D, k.h, w(k.body)));
    } else out.push(...boxPolys(xa, y, z - k.h / 2, L, D, k.h, w(k.body)));
    // 등 무늬 / 등지느러미
    if (k.patch) out.push(...boxPolys(f.x - L * 0.2, y + 0.1, z + k.h / 2 - 0.2, L * 0.4, D - 0.2, 0.9, w(k.patch)));
    else if (k !== TETRA) out.push(...boxPolys(f.x - L * 0.15, f.y - 0.3, z + k.h / 2, L * 0.3, 0.6, 1, w(k.tail)));
    // 눈: 앞쪽, 카메라 쪽(+y) 면
    if (squash > 0.6) {
      const ex = f.dir > 0 ? xa + L - 1.6 : xa + 0.7;
      out.push(...boxPolys(ex, y + D, z + 0.1, 0.9, 0.15, 0.9, 0x1a1c22, { top: false, right: false }));
    }
    return out;
  }
}
