import Phaser from 'phaser';
import { reuseCanvas, reuseCanvasTexture } from '../reuse';

/**
 * 창밖 풍경: 비 내리는 밤 도시. canvas 2D로 그려서 아이소 벽면(x = 0 평면)에 affine 변환으로 투영한다.
 * - 정적 레이어(하늘, 3겹 스카이라인, 보케 불빛, 안개)는 한 번만 그리고
 * - 빗줄기, 유리에 맺힌 물방울(뒤집힌 굴절), 흘러내리는 물줄기, 번개는 매 프레임(30fps) 다시 그린다.
 * 여러 창이 하나의 파노라마를 나눠 보여서 창 사이로 풍경이 이어진다.
 */

// 해상도를 낮춰도 비·물방울은 원래 흐릿한 것이라 티가 안 난다. 매 프레임 텍스처 업로드량을 줄이는 게 더 중요
const RES = 2; // 월드 유닛당 픽셀 (벽 평면 캔버스)
const OUT = 2; // 화면 텍스처 해상도 배율

function rand(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 100000) / 100000;
  };
}

/** 창들이 공유하는 파노라마 (벽 평면 좌표: 가로 = y, 세로 = z) */
class Panorama {
  sharp: HTMLCanvasElement;
  soft: HTMLCanvasElement;

  constructor(
    readonly y0: number,
    readonly y1: number,
    readonly z0: number,
    readonly z1: number,
  ) {
    const w = Math.ceil((y1 - y0) * RES);
    const h = Math.ceil((z1 - z0) * RES);
    this.sharp = document.createElement('canvas');
    this.sharp.width = w;
    this.sharp.height = h;
    this.paint(this.sharp.getContext('2d')!, w, h);
    // 젖은 유리 너머로 보이는 살짝 뭉개진 버전
    this.soft = document.createElement('canvas');
    this.soft.width = w;
    this.soft.height = h;
    const sc = this.soft.getContext('2d')!;
    sc.filter = 'blur(2.4px)';
    sc.drawImage(this.sharp, 0, 0);
  }

  private paint(c: CanvasRenderingContext2D, w: number, h: number) {
    const R = rand(7);
    // 하늘: 비구름 낀 밤 + 지평선에 남은 노을과 도시 불빛 반사
    const sky = c.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#070a14');
    sky.addColorStop(0.35, '#121a2c');
    sky.addColorStop(0.62, '#2a2a40');
    sky.addColorStop(0.8, '#5a3c48');
    sky.addColorStop(0.92, '#8a5446');
    sky.addColorStop(1, '#6a4038');
    c.fillStyle = sky;
    c.fillRect(0, 0, w, h);

    // 구름 덩어리 (흐릿한 큰 타원)
    c.save();
    c.filter = 'blur(18px)';
    for (let i = 0; i < 14; i++) {
      c.fillStyle = `rgba(${40 + R() * 30},${45 + R() * 30},${70 + R() * 30},${0.25 + R() * 0.25})`;
      c.beginPath();
      c.ellipse(R() * w, R() * h * 0.45, 60 + R() * 120, 18 + R() * 30, 0, 0, Math.PI * 2);
      c.fill();
    }
    c.restore();

    // 스카이라인 3겹: 멀수록 흐리고 푸르게
    const layers = [
      { base: 0.62, maxH: 0.42, color: [34, 38, 58], blur: 2.2, win: 0.12, winA: 0.35, minW: 14, maxW: 34 },
      { base: 0.74, maxH: 0.5, color: [20, 22, 34], blur: 0.9, win: 0.22, winA: 0.7, minW: 18, maxW: 46 },
      { base: 0.88, maxH: 0.42, color: [11, 12, 20], blur: 0, win: 0.3, winA: 0.95, minW: 26, maxW: 64 },
    ];
    for (const L of layers) {
      c.save();
      if (L.blur) c.filter = `blur(${L.blur}px)`;
      let x = -10;
      while (x < w + 10) {
        const bw = (L.minW + R() * (L.maxW - L.minW)) * RES * 0.5;
        const bh = (0.12 + R() * L.maxH) * h;
        const top = h * L.base - bh;
        const [r, g, b] = L.color;
        c.fillStyle = `rgb(${r},${g},${b})`;
        c.fillRect(x, top, bw, h - top);
        // 옥상 디테일
        if (R() < 0.35) c.fillRect(x + bw * 0.3, top - 6 * RES * 0.5, bw * 0.15, 6 * RES * 0.5);
        if (R() < 0.25) {
          c.fillStyle = 'rgba(255,60,50,0.9)';
          c.fillRect(x + bw * 0.5, top - 10, 2, 2);
        }
        // 창문 불빛
        const cw = 3;
        const ch = 4;
        for (let wy = top + 6; wy < h - 4; wy += ch + 4) {
          for (let wx = x + 4; wx < x + bw - 4; wx += cw + 4) {
            if (R() > L.win) continue;
            const warm = R() < 0.7;
            const a = L.winA * (0.4 + R() * 0.6);
            c.fillStyle = warm ? `rgba(255,${190 + R() * 40},${110 + R() * 50},${a})` : `rgba(${150 + R() * 40},${190 + R() * 30},255,${a})`;
            c.fillRect(wx, wy, cw, ch);
          }
        }
        x += bw + R() * 6;
      }
      c.restore();
    }

    // 거리 불빛 보케 (초점 밖)
    c.save();
    c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 46; i++) {
      const x = R() * w;
      const y = h * (0.8 + R() * 0.2);
      const r = 6 + R() * 18;
      const pick = R();
      const col = pick < 0.45 ? [255, 170, 90] : pick < 0.7 ? [255, 70, 60] : pick < 0.88 ? [255, 240, 210] : [120, 190, 255];
      const g = c.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(${col[0]},${col[1]},${col[2]},${0.35 + R() * 0.3})`);
      g.addColorStop(0.7, `rgba(${col[0]},${col[1]},${col[2]},0.12)`);
      g.addColorStop(1, `rgba(${col[0]},${col[1]},${col[2]},0)`);
      c.fillStyle = g;
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      c.fill();
    }
    c.restore();

    // 빗속 안개 (아래쪽이 뿌옇게, 도시 불빛을 머금은 색)
    const fog = c.createLinearGradient(0, h * 0.45, 0, h);
    fog.addColorStop(0, 'rgba(120,110,130,0)');
    fog.addColorStop(0.6, 'rgba(150,120,120,0.16)');
    fog.addColorStop(1, 'rgba(180,140,120,0.28)');
    c.fillStyle = fog;
    c.fillRect(0, 0, w, h);
  }
}

interface Drop {
  x: number;
  y: number;
  r: number;
  vy: number;
  sliding: boolean;
  trail: { x: number; y: number; r: number; a: number }[];
}

interface Streak {
  x: number;
  y: number;
  len: number;
  v: number;
  a: number;
}

/** 창 하나 */
class RainWindow {
  private tex: Phaser.Textures.CanvasTexture;
  private plane: HTMLCanvasElement;
  private pc: CanvasRenderingContext2D;
  private pw: number;
  private ph: number;
  private ox: number; // 파노라마 안에서 이 창의 시작 위치(px)
  private oy: number;
  private drops: Drop[] = [];
  private streaks: Streak[] = [];
  private R = rand(Math.floor(Math.random() * 1e6));
  private minX: number;
  private minY: number;
  private haze: CanvasGradient | null = null;

  constructor(
    scene: Phaser.Scene,
    private pano: Panorama,
    private y0: number,
    private y1: number,
    private z0: number,
    private z1: number,
    depth: number,
    key: string,
  ) {
    this.pw = Math.ceil((y1 - y0) * RES);
    this.ph = Math.ceil((z1 - z0) * RES);
    this.ox = (y0 - pano.y0) * RES;
    this.oy = (pano.z1 - z1) * RES;
    this.plane = reuseCanvas(`${key}-plane`, this.pw, this.ph);
    this.pc = this.plane.getContext('2d')!;

    // 화면상 평행사변형의 경계 상자
    this.minX = -y1;
    const maxX = -y0;
    this.minY = y0 / 2 - z1;
    const maxY = y1 / 2 - z0;
    const tw = Math.ceil((maxX - this.minX) * OUT);
    const th = Math.ceil((maxY - this.minY) * OUT);
    this.tex = reuseCanvasTexture(scene, key, tw, th);
    scene.add
      .image(this.minX, this.minY, key)
      .setOrigin(0, 0)
      .setDisplaySize(maxX - this.minX, maxY - this.minY)
      .setDepth(depth);

    for (let i = 0; i < 18; i++) this.drops.push(this.newDrop(true));
    for (let i = 0; i < 60; i++) this.streaks.push(this.newStreak(true));
  }

  private newDrop(anywhere: boolean): Drop {
    const R = this.R;
    return {
      x: R() * this.pw,
      y: anywhere ? R() * this.ph : -10,
      r: (0.8 + R() * 2.2) * RES,
      vy: 0,
      sliding: false,
      trail: [],
    };
  }

  private newStreak(anywhere: boolean): Streak {
    const R = this.R;
    return {
      x: R() * (this.pw + 40) - 20,
      y: anywhere ? R() * this.ph : -R() * 60,
      len: (6 + R() * 14) * RES,
      v: (260 + R() * 240) * RES,
      a: 0.08 + R() * 0.18,
    };
  }

  update(dt: number, flash: number) {
    const c = this.pc;
    const { pw, ph, R } = this;

    // 1. 젖은 유리 너머 (살짝 뭉개진) 풍경
    c.globalCompositeOperation = 'source-over';
    c.drawImage(this.pano.soft, this.ox, this.oy, pw, ph, 0, 0, pw, ph);

    // 2. 바깥 빗줄기 (바람에 살짝 기울게)
    c.lineCap = 'round';
    c.lineWidth = 0.55 * RES;
    for (const s of this.streaks) {
      s.y += s.v * dt;
      s.x -= s.v * dt * 0.12;
      if (s.y - s.len > ph) Object.assign(s, this.newStreak(false));
      c.strokeStyle = `rgba(205,215,235,${s.a})`;
      c.beginPath();
      c.moveTo(s.x, s.y);
      c.lineTo(s.x + s.len * 0.12, s.y - s.len);
      c.stroke();
    }

    // 3. 번개
    if (flash > 0) {
      c.fillStyle = `rgba(200,215,255,${flash * 0.55})`;
      c.fillRect(0, 0, pw, ph);
    }

    // 4. 유리 김서림 + 실내 반사
    if (!this.haze) {
      this.haze = c.createLinearGradient(0, 0, 0, ph);
      this.haze.addColorStop(0, 'rgba(160,170,190,0.05)');
      this.haze.addColorStop(1, 'rgba(255,190,140,0.09)');
    }
    c.fillStyle = this.haze;
    c.fillRect(0, 0, pw, ph);

    // 5. 유리 물방울: 안쪽은 풍경이 뒤집혀 선명하게 비친다 (굴절)
    for (const d of this.drops) {
      if (!d.sliding && R() < 0.0025 * (d.r / RES)) d.sliding = true;
      if (d.sliding) {
        d.vy = Math.min(d.vy + 120 * RES * dt, 70 * RES);
        d.y += d.vy * dt;
        d.x += (R() - 0.5) * 0.6;
        if (R() < 0.35) d.trail.push({ x: d.x + (R() - 0.5) * 2, y: d.y - d.r, r: d.r * (0.25 + R() * 0.25), a: 1 });
        if (d.y - d.r > ph) Object.assign(d, this.newDrop(false), { y: R() * ph * 0.6 });
      }
      // 물줄기 자국은 굴절 없이 작은 점으로만 (clip + drawImage 를 수백 번 하지 않게)
      for (const t of d.trail) {
        t.a -= dt * 0.25;
        if (t.a <= 0) continue;
        c.fillStyle = `rgba(220,230,245,${0.35 * t.a})`;
        c.fillRect(t.x - t.r / 2, t.y - t.r / 2, t.r, t.r);
      }
      d.trail = d.trail.filter((t) => t.a > 0).slice(-12);
      this.drawDrop(d.x, d.y, d.r, 1);
    }
    // 새로 맺히는 작은 물방울
    if (R() < 0.2 && this.drops.length < 22) this.drops.push(this.newDrop(true));

    // 6. 벽 평면 → 화면 평행사변형으로 투영
    const t = this.tex.context;
    t.setTransform(1, 0, 0, 1, 0, 0);
    t.clearRect(0, 0, this.tex.width, this.tex.height);
    const H = this.z1 - this.z0;
    t.setTransform(-OUT / RES, OUT / (2 * RES), 0, OUT / RES, OUT * (-this.y0 - this.minX), OUT * (this.y0 / 2 - this.z0 - H - this.minY));
    t.drawImage(this.plane, 0, 0);
    this.tex.refresh();
  }

  private drawDrop(x: number, y: number, r: number, alpha: number) {
    if (alpha <= 0.02 || r < 0.6) return;
    const c = this.pc;
    c.save();
    c.globalAlpha = alpha;
    c.beginPath();
    c.ellipse(x, y, r, r * 1.12, 0, 0, Math.PI * 2);
    c.clip();
    // 뒤집힌 선명한 풍경 (볼록렌즈 굴절)
    const k = 3.2;
    c.translate(x, y);
    c.scale(1, -1);
    c.drawImage(this.pano.sharp, this.ox + x - r * k, this.oy + y - r * k, r * 2 * k, r * 2 * k, -r, -r * 1.12, r * 2, r * 2.24);
    c.restore();
    c.save();
    c.globalAlpha = alpha;
    // 가장자리 어두운 테 + 하이라이트
    const rim = this.pc.createRadialGradient(x, y, r * 0.55, x, y, r * 1.12);
    rim.addColorStop(0, 'rgba(0,0,0,0)');
    rim.addColorStop(1, 'rgba(5,8,16,0.55)');
    c.fillStyle = rim;
    c.beginPath();
    c.ellipse(x, y, r, r * 1.12, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = 'rgba(255,255,255,0.55)';
    c.beginPath();
    c.arc(x - r * 0.35, y - r * 0.45, Math.max(0.6, r * 0.18), 0, Math.PI * 2);
    c.fill();
    c.restore();
  }
}

/** 창 여러 개를 만들고 30fps로 갱신한다 */
const PANOS = new Map<string, Panorama>();

export function createRainWindows(scene: Phaser.Scene, windows: [number, number][], z0: number, z1: number, depth: number) {
  const ys = windows.flat();
  // 흐린 도시 배경은 만들 때 GPU 블러가 무거워서(0.1초 넘게 멈춤) 한 번만 만들고 계속 쓴다
  const panoKey = `${Math.min(...ys)},${Math.max(...ys)},${z0},${z1}`;
  let pano = PANOS.get(panoKey);
  if (!pano) {
    pano = new Panorama(Math.min(...ys), Math.max(...ys), z0, z1);
    PANOS.set(panoKey, pano);
  }
  const list = windows.map(([a, b], i) => new RainWindow(scene, pano, a, b, z0, z1, depth, `rain-window-${i}`));

  let acc = 0;
  let flash = 0;
  let turn = 0; // 한 프레임에 창 하나씩만 다시 그린다 (프레임 시간 튐 방지)
  let nextBolt = 8 + Math.random() * 14;
  const tick = (_t: number, delta: number) => {
    acc += delta;
    if (acc < 50 / list.length) return; // 창마다 20fps, 매 갱신은 창 하나만
    const dt = Math.min(acc, 100) / 1000;
    acc = 0;
    nextBolt -= dt;
    if (nextBolt <= 0) {
      flash = 1;
      nextBolt = 12 + Math.random() * 22;
    }
    flash = Math.max(0, flash - dt * (flash > 0.5 ? 6 : 2.2));
    list[turn % list.length]!.update(dt * list.length, flash);
    turn++;
  };
  scene.events.on(Phaser.Scenes.Events.UPDATE, tick);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => scene.events.off(Phaser.Scenes.Events.UPDATE, tick));
  scene.events.once(Phaser.Scenes.Events.DESTROY, () => scene.events.off(Phaser.Scenes.Events.UPDATE, tick));
}
