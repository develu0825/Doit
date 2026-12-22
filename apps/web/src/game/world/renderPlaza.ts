import Phaser from 'phaser';
import { UNIT as U, boxPolys, depthOf, fillPolys, shade, type Poly, type Pt } from '../iso';
import { bakeStatic, markStatic } from '../bake';
import { GlowLayer } from './glow';
import { PLAZA_CAFES, type CafeMap, type Furniture } from './cafe';

/**
 * 광장: 반 카페 넷(건물 정면)이 뒤를 둘러싸고, 가운데 크리스마스 트리, 벤치, 가로등, 눈 쌓인 돌바닥, 내리는 눈.
 * 정적인 건 전부 구워 두고, 트리 전구 반짝임과 눈만 매 프레임 그린다.
 */

const P = (x: number, y: number, z = 0): Pt => [x - y, (x + y) / 2 - z];
const box = (out: Poly[], x: number, y: number, z: number, w: number, d: number, h: number, color: number, faces?: Parameters<typeof boxPolys>[7]) =>
  out.push(...boxPolys(x, y, z, w, d, h, color, faces));
const add = (scene: Phaser.Scene, polys: Poly[], depth: number) => {
  const g = markStatic(scene.add.graphics());
  fillPolys(g, polys);
  return g.setDepth(depth);
};
/** 오른쪽 뒷벽(y=0) / 왼쪽 뒷벽(x=0) 위 사각형 */
const onRow0 = (x0: number, x1: number, z0: number, z1: number, color: number, yo = 0.3, alpha?: number): Poly => ({
  color,
  alpha,
  pts: [P(x0, yo, z0), P(x1, yo, z0), P(x1, yo, z1), P(x0, yo, z1)],
});
const onCol0 = (y0: number, y1: number, z0: number, z1: number, color: number, xo = 0.3, alpha?: number): Poly => ({
  color,
  alpha,
  pts: [P(xo, y0, z0), P(xo, y1, z0), P(xo, y1, z1), P(xo, y0, z1)],
});

const hash = (a: number, b: number) => {
  const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return x - Math.floor(x);
};

const WALL_H = 170;
/** 반마다 건물 벽 색 */
const FACADE: Record<string, { wall: number; trim: number; awning: number }> = {
  'cafe-2-1': { wall: 0xb5683f, trim: 0x6e3f27, awning: 0x2f5d4a },
  'cafe-2-2': { wall: 0x3f7f7a, trim: 0x24504c, awning: 0xc9a04a },
  cafe: { wall: 0xc9a04a, trim: 0x7a5a24, awning: 0x9a3a2e },
  'cafe-2-4': { wall: 0x34466e, trim: 0x1f2b48, awning: 0xd9cbb0 },
};

export function renderPlaza(scene: Phaser.Scene, map: CafeMap): GlowLayer {
  const glow = new GlowLayer(scene, 1e6);
  const W = map.cols * U;
  const D = map.rows * U;

  // ── 바닥: 돌 포장 + 군데군데 눈 ──
  const ground: Poly[] = [];
  for (let r = 0; r < map.rows; r++)
    for (let c = 0; c < map.cols; c++) {
      const v = hash(c, r);
      const col = shade(0x6f6a66, (v - 0.5) * 0.12);
      ground.push({ color: col, pts: [P(c * U + 0.6, r * U + 0.6), P((c + 1) * U - 0.6, r * U + 0.6), P((c + 1) * U - 0.6, (r + 1) * U - 0.6), P(c * U + 0.6, (r + 1) * U - 0.6)] });
      if (v > 0.55) {
        // 눈 무더기 (가장자리일수록 많이)
        const edge = Math.min(c, r, map.cols - 1 - c, map.rows - 1 - r) < 2 ? 1 : 0.6;
        const s = U * (0.3 + hash(r, c) * 0.4) * edge;
        const ox = c * U + hash(c + 7, r) * (U - s);
        const oy = r * U + hash(c, r + 7) * (U - s);
        ground.push({ color: 0xe9eef2, alpha: 0.85, pts: [P(ox, oy), P(ox + s, oy), P(ox + s, oy + s * 0.8), P(ox, oy + s * 0.8)] });
      }
    }
  // 바닥 틈(줄눈) 색: 전체 바닥 밑에 어두운 판
  add(scene, [{ color: 0x3e3a38, pts: [P(0, 0), P(W, 0), P(W, D), P(0, D)] }], -1e7 - 1);
  add(scene, ground, -1e7);

  // ── 건물 정면 ──
  const wall: Poly[] = [];
  // 건물 사이 골목 벽 (어두운 벽돌)
  wall.push(onRow0(0, W, 0, WALL_H, 0x4a3a36, 0.1));
  wall.push(onCol0(0, D, 0, WALL_H, 0x55433e, 0.1));
  const signs: { x: number; y: number; text: string; color: string }[] = [];
  for (const cf of PLAZA_CAFES) {
    const f = FACADE[cf.cafe] ?? FACADE.cafe!;
    const [a, b] = [cf.span[0] * U, cf.span[1] * U];
    const [d0, d1] = [cf.door[0] * U, cf.door[1] * U];
    const on = cf.side === 'row0' ? onRow0 : onCol0;
    wall.push(on(a, b, 0, WALL_H, f.wall));
    wall.push(on(a, b, WALL_H - 10, WALL_H, f.trim)); // 지붕 테
    wall.push(on(a, b, 0, 8, shade(f.trim, -0.1))); // 걸레받이
    // 큰 창 둘 (불 켜진 카페 안)
    const pane = (p0: number, p1: number) => {
      wall.push(on(p0 - 3, p1 + 3, 22, 98, f.trim));
      wall.push({ ...on(p0, p1, 26, 94, 0xffd59a), colors: [0xffb877, 0xffb877, 0xfff0c8, 0xfff0c8] });
      wall.push(on((p0 + p1) / 2 - 1.2, (p0 + p1) / 2 + 1.2, 26, 94, f.trim));
      wall.push(on(p0, p1, 58, 60.5, f.trim));
    };
    if (d0 - a > 40) pane(a + 10, d0 - 12);
    if (b - d1 > 40) pane(d1 + 12, b - 10);
    // 문 (위쪽 유리, 따뜻한 빛)
    wall.push(on(d0 - 3, d1 + 3, 0, 84, f.trim));
    wall.push(on(d0, d1, 0, 80, 0x5a3b2c));
    wall.push({ ...on(d0 + 5, d1 - 5, 44, 74, 0xffd59a), colors: [0xffc27a, 0xffc27a, 0xffe7b8, 0xffe7b8] });
    wall.push(on(d1 - 9, d1 - 6, 34, 38, 0xd9b25e));
    // 차양 (줄무늬)
    for (let i = 0, x = a + 6; x < b - 6; i++, x += 12) wall.push(on(x, Math.min(x + 12, b - 6), 104, 116, i % 2 ? f.awning : 0xf1ece4, 2));
    // 간판
    wall.push(on((a + b) / 2 - 44, (a + b) / 2 + 44, 126, 150, 0x2a211c, 1));
    const mid = (a + b) / 2;
    const [sx, sy] = cf.side === 'row0' ? P(mid, 1, 138) : P(1, mid, 138);
    signs.push({ x: sx, y: sy, text: `2학년 ${cf.short}`, color: cf.cafe === 'cafe' ? '#ffd59a' : '#f1e6d2' });
    // 창 아래 화단
    const [g0, g1] = [a + 8, d0 - 14];
    if (g1 - g0 > 20) {
      if (cf.side === 'row0') {
        box(wall, g0, 0, 0, g1 - g0, 10, 14, f.trim);
        box(wall, g0 + 2, 1, 14, g1 - g0 - 4, 8, 6, 0x3f7a48);
        box(wall, g0 + 2, 1, 19, g1 - g0 - 4, 8, 2, 0xeef3f6);
      } else {
        box(wall, 0, g0, 0, 10, g1 - g0, 14, f.trim);
        box(wall, 1, g0 + 2, 14, 8, g1 - g0 - 4, 6, 0x3f7a48);
        box(wall, 1, g0 + 2, 19, 8, g1 - g0 - 4, 2, 0xeef3f6);
      }
    }
    // 창빛이 바닥으로 번짐
    const [lx, ly] = cf.side === 'row0' ? P((a + b) / 2, 30) : P(30, (a + b) / 2);
    glow.fillStyle(0xffb877, 0.16).fillEllipse(lx, ly, (b - a) * 1.1, 70);
  }
  // 모서리 기둥
  box(wall, 0, 0, 0, 10, 10, WALL_H + 6, 0x3a2c26);
  add(scene, wall, -1e7 + 1);
  for (const s of signs)
    scene.add
      .text(s.x, s.y, s.text, { fontFamily: 'Galmuri11, sans-serif', fontSize: '12px', color: s.color, stroke: '#1a120d', strokeThickness: 3, resolution: 2 })
      .setOrigin(0.5)
      .setDepth(-1e7 + 2);

  // ── 가구 ──
  for (const f of map.furniture) renderPiece(scene, f, glow);

  // ── 트리 전구 반짝임 + 내리는 눈 (매 프레임) ──
  const tree = map.furniture.find((f) => f.kind === 'tree');
  if (tree) twinkle(scene, tree);
  snowfall(scene, map);
  bakeStatic(scene, `floor${map.floor}`);
  return glow;
}

function renderPiece(scene: Phaser.Scene, f: Furniture, glow: GlowLayer) {
  const p: Poly[] = [];
  const x = f.col * U;
  const y = f.row * U;
  switch (f.kind) {
    case 'tree': {
      const cx = x + (f.w * U) / 2;
      const cy = y + (f.d * U) / 2;
      // 눈 둔덕 + 선물 상자
      p.push({ color: 0xeef3f6, pts: [P(x + 4, y + 4), P(x + f.w * U - 4, y + 4), P(x + f.w * U - 4, y + f.d * U - 4), P(x + 4, y + f.d * U - 4)] });
      box(p, cx - 7, cy - 7, 0, 14, 14, 22, 0x5a3b2c);
      const tiers = 6;
      for (let i = 0; i < tiers; i++) {
        const s = 44 - i * 6.5;
        const z = 16 + i * 22;
        box(p, cx - s, cy - s, z, s * 2, s * 2, 24, shade(0x2f6b45, i * 0.03));
        // 눈 얹힌 가장자리
        box(p, cx - s, cy - s, z + 24, s * 2, s * 2, 1.6, 0xe6eef2, { left: false, right: false });
        // 장식 공 (보이는 두 면)
        for (let k = 0; k < 4; k++) {
          const colr = [0xc8433a, 0xe0b84a, 0xd8dde4, 0x3f6fbf][(i + k) % 4]!;
          const t = 0.15 + k * 0.23;
          box(p, cx - s + s * 2 * t, cy + s - 0.5, z + 6 + ((k * 7) % 12), 4.5, 3, 4.5, colr);
          box(p, cx + s - 0.5, cy - s + s * 2 * (1 - t), z + 4 + ((k * 5) % 14), 3, 4.5, 4.5, colr);
        }
      }
      // 별
      const sz = 16 + tiers * 22 + 4;
      box(p, cx - 3, cy - 3, sz, 6, 6, 14, 0xffd24a);
      box(p, cx - 8, cy - 2, sz + 5, 16, 4, 4, 0xffd24a);
      box(p, cx - 2, cy - 8, sz + 5, 4, 16, 4, 0xffd24a);
      const [gx, gy] = P(cx, cy, sz + 8);
      glow.fillStyle(0xffe08a, 0.5).fillEllipse(gx, gy, 46, 46);
      const [bx, by] = P(cx, cy, 60);
      glow.fillStyle(0xffd08a, 0.14).fillEllipse(bx, by, 180, 200);
      // 선물
      const gifts: [number, number, number, number, number, number][] = [
        [cx + 16, cy + 30, 12, 10, 10, 0xc8433a],
        [cx - 30, cy + 34, 14, 12, 8, 0x3f6fbf],
        [cx + 34, cy - 8, 10, 12, 12, 0xe0b84a],
        [cx + 2, cy + 40, 9, 9, 7, 0x6aa36f],
      ];
      for (const [gx2, gy2, w, d, h, c] of gifts) {
        box(p, gx2, gy2, 0, w, d, h, c);
        box(p, gx2 + w / 2 - 1, gy2, 0, 2, d, h + 0.4, 0xf1ece4);
        box(p, gx2, gy2 + d / 2 - 1, 0, w, 2, h + 0.4, 0xf1ece4);
      }
      add(scene, p, depthOf(f.col + f.w / 2, f.row + f.d / 2) + 40);
      return;
    }
    case 'bench': {
      // 한 칸씩 잘라 그려서 앞을 지나가는 사람과 앞뒤가 맞게
      const horizontal = f.w > f.d;
      const n = horizontal ? f.w : f.d;
      for (let i = 0; i < n; i++) {
        const q: Poly[] = [];
        const bx = horizontal ? x + i * U : x;
        const by = horizontal ? y : y + i * U;
        const first = i === 0;
        const last = i === n - 1;
        // 다리 (양 끝)
        if (first || last) {
          const lx = horizontal ? bx + (first ? 3 : U - 6) : bx + 6;
          const ly = horizontal ? by + 6 : by + (first ? 3 : U - 6);
          box(q, lx, ly, 0, 3, 3, 12, 0x2c2530);
          box(q, horizontal ? lx : lx + 17, horizontal ? ly + 17 : ly, 0, 3, 3, 12, 0x2c2530);
        }
        // 앉는 판 (나무 살)
        for (let k = 0; k < 3; k++) {
          if (horizontal) box(q, bx, by + 5 + k * 7, 12, U, 6, 2.4, 0xa8744a, { right: last });
          else box(q, bx + 5 + k * 7, by, 12, 6, U, 2.4, 0xa8744a, { right: true, left: last });
        }
        // 등받이: 트리 반대쪽
        const back = f.facing;
        if (back === 'pr') box(q, bx, by + 2, 15, U, 3, 14, 0x8a5d40, { right: last });
        if (back === 'nr') box(q, bx, by + U - 5, 15, U, 3, 14, 0x8a5d40, { right: last });
        if (back === 'pc') box(q, bx + 2, by, 15, 3, U, 14, 0x8a5d40, { left: last });
        if (back === 'nc') box(q, bx + U - 5, by, 15, 3, U, 14, 0x8a5d40, { left: last });
        // 등받이·앉는 판 위 눈 조금
        box(q, bx + 4, by + 4, 14.4, 6, 4, 0.8, 0xeef3f6);
        add(scene, q, depthOf((horizontal ? f.col + i : f.col) + 0.5, (horizontal ? f.row : f.row + i) + 0.5));
      }
      return;
    }
    case 'streetLamp': {
      const cx = x + U / 2;
      const cy = y + U / 2;
      box(p, cx - 4, cy - 4, 0, 8, 8, 4, 0x2c2530);
      box(p, cx - 1.5, cy - 1.5, 4, 3, 3, 92, 0x2c2530);
      box(p, cx - 6, cy - 6, 96, 12, 12, 2, 0x2c2530);
      box(p, cx - 5, cy - 5, 98, 10, 10, 12, 0xffe2b0);
      box(p, cx - 6.5, cy - 6.5, 110, 13, 13, 3, 0x2c2530);
      box(p, cx - 5, cy - 5, 113, 10, 10, 1.2, 0xeef3f6);
      const [gx, gy] = P(cx, cy, 104);
      glow.fillStyle(0xffd08a, 0.42).fillEllipse(gx, gy, 54, 54);
      const [fx, fy] = P(cx, cy, 0);
      glow.fillStyle(0xffc27a, 0.12).fillEllipse(fx, fy, 150, 76);
      add(scene, p, depthOf(f.col + 0.5, f.row + 0.5));
      return;
    }
    case 'plant': {
      const cx = x + U / 2;
      const cy = y + U / 2;
      box(p, cx - 9, cy - 9, 0, 18, 18, 14, 0x5a3b2c);
      box(p, cx - 11, cy - 11, 14, 22, 22, 14, 0x2f6b45);
      box(p, cx - 7, cy - 7, 28, 14, 14, 12, 0x3f7a48);
      box(p, cx - 7, cy - 7, 40, 14, 14, 2, 0xeef3f6);
      box(p, cx - 11, cy - 11, 28, 22, 22, 1.4, 0xeef3f6, { left: false, right: false });
      add(scene, p, depthOf(f.col + 0.5, f.row + 0.5));
      return;
    }
  }
}

/** 트리 전구: 나선으로 감은 작은 불빛들이 하나씩 켜졌다 꺼진다 */
function twinkle(scene: Phaser.Scene, f: Furniture) {
  const cx = f.col * U + (f.w * U) / 2;
  const cy = f.row * U + (f.d * U) / 2;
  const bulbs: { x: number; y: number; color: number; phase: number }[] = [];
  const colors = [0xffd27a, 0xff8a6a, 0x9fd8ff, 0xfff2c8, 0xb8f08a];
  for (let i = 0; i < 6; i++) {
    const s = 44 - i * 6.5;
    const z = 16 + i * 22 + 12;
    for (let k = 0; k < 7; k++) {
      const t = (k + 0.5) / 7;
      // 보이는 두 면(왼쪽 +y 면, 오른쪽 +x 면)을 번갈아
      const [px, py] = k % 2 ? P(cx - s + s * 2 * t, cy + s + 0.6, z + Math.sin(k + i) * 6) : P(cx + s + 0.6, cy - s + s * 2 * t, z + Math.cos(k + i) * 6);
      bulbs.push({ x: px, y: py, color: colors[(i * 7 + k) % colors.length]!, phase: hash(i, k) * Math.PI * 2 });
    }
  }
  const g = scene.add.graphics().setDepth(depthOf(f.col + f.w / 2, f.row + f.d / 2) + 41);
  const halo = scene.add.graphics().setDepth(1e6 + 1).setBlendMode(Phaser.BlendModes.ADD);
  let last = 0;
  const draw = (time: number) => {
    if (time - last < 120) return;
    last = time;
    g.clear();
    halo.clear();
    const t = time / 1000;
    for (const b of bulbs) {
      const on = 0.5 + 0.5 * Math.sin(t * 2.4 + b.phase);
      g.fillStyle(b.color, 0.45 + on * 0.55).fillRect(b.x - 1.6, b.y - 1.6, 3.2, 3.2);
      if (on > 0.6) halo.fillStyle(b.color, 0.22 * on).fillCircle(b.x, b.y, 6);
    }
  };
  scene.events.on(Phaser.Scenes.Events.UPDATE, draw);
  const off = () => scene.events.off(Phaser.Scenes.Events.UPDATE, draw);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, off);
  scene.events.once(Phaser.Scenes.Events.DESTROY, off);
}

/** 내리는 눈: 화면 위에서 천천히 흔들리며 떨어지는 작은 점들 */
function snowfall(scene: Phaser.Scene, map: CafeMap) {
  const W = map.cols * U;
  const D = map.rows * U;
  const left = P(0, D)[0] - 80;
  const right = P(W, 0)[0] + 80;
  const top = P(0, 0, WALL_H + 60)[1];
  const bottom = P(W, D)[1] + 40;
  const flakes = Array.from({ length: 110 }, (_, i) => ({
    x: left + hash(i, 1) * (right - left),
    y: top + hash(i, 2) * (bottom - top),
    v: 14 + hash(i, 3) * 18,
    s: 1 + hash(i, 4) * 1.6,
    ph: hash(i, 5) * 6.28,
  }));
  const g = scene.add.graphics().setDepth(1e6 + 5);
  let lastT = 0;
  const step = (time: number) => {
    const dt = lastT ? Math.min(0.05, (time - lastT) / 1000) : 0;
    lastT = time;
    g.clear();
    g.fillStyle(0xffffff, 0.8);
    for (const f of flakes) {
      f.y += f.v * dt;
      f.x += Math.sin(time / 900 + f.ph) * 6 * dt;
      if (f.y > bottom) {
        f.y = top;
        f.x = left + Math.random() * (right - left);
      }
      g.fillRect(f.x, f.y, f.s, f.s);
    }
  };
  scene.events.on(Phaser.Scenes.Events.UPDATE, step);
  const off = () => scene.events.off(Phaser.Scenes.Events.UPDATE, step);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, off);
  scene.events.once(Phaser.Scenes.Events.DESTROY, off);
}
