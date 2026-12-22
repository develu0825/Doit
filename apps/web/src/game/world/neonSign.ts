import Phaser from 'phaser';
import { neonPhrase } from './neonPhrases';

/** 문구가 바뀌는 주기: 20분. 시각으로 정해지므로 모두가 같은 문구를 본다 */
export const NEON_INTERVAL_MS = 20 * 60 * 1000;

const RES = 5; // 벽 평면 월드 유닛당 픽셀
const OUT = 3;

// 예전 DOIT 네온과 같은 따뜻한 주황 한 가지만 쓴다
const TUBE = '#ffe2bf';
const GLOW = '#ff8a3c';

/** 픽셀 폰트로 한 줄을 그려서 켜진 픽셀 좌표만 뽑는다 (안티앨리어싱 회색은 버림) */
function rasterize(text: string): { w: number; h: number; px: [number, number][] } {
  const c = document.createElement('canvas');
  c.width = 400;
  c.height = 16;
  const x = c.getContext('2d', { willReadFrequently: true })!;
  x.font = '11px Galmuri11';
  x.textBaseline = 'top';
  x.fillStyle = '#fff';
  x.fillText(text, 0, 1);
  const w = Math.ceil(x.measureText(text).width);
  const data = x.getImageData(0, 0, w, 16).data;
  const px: [number, number][] = [];
  for (let yy = 0; yy < 16; yy++) for (let xx = 0; xx < w; xx++) if (data[(yy * w + xx) * 4 + 3]! > 140) px.push([xx, yy]);
  return { w, h: 14, px };
}

/**
 * 오른쪽 벽(y = 0 평면)에 붙은 네온사인. 모두가 같은 문구를 보도록 시각으로 번호를 정한다.
 * 바뀔 때는 진짜 네온처럼 깜빡이며 꺼졌다가 지직거리며 켜진다.
 */
export function createNeonSign(scene: Phaser.Scene, x0: number, x1: number, z0: number, z1: number, depth: number) {
  const pw = Math.ceil((x1 - x0) * RES);
  const ph = Math.ceil((z1 - z0) * RES);
  const plane = document.createElement('canvas');
  plane.width = pw;
  plane.height = ph;
  const pc = plane.getContext('2d')!;

  const minX = x0;
  const maxX = x1;
  const minY = x0 / 2 - z1;
  const maxY = x1 / 2 - z0;
  const key = 'neon-sign';
  if (scene.textures.exists(key)) scene.textures.remove(key);
  const tex = scene.textures.createCanvas(key, Math.ceil((maxX - minX) * OUT), Math.ceil((maxY - minY) * OUT))!;
  const img = scene.add.image(minX, minY, key).setOrigin(0, 0).setDisplaySize(maxX - minX, maxY - minY).setDepth(depth);
  // 벽에 번지는 빛
  const halo = scene.add.graphics().setDepth(depth - 0.1).setBlendMode(Phaser.BlendModes.ADD);

  const draw = (n: number) => {
    const text = neonPhrase(n);
    pc.clearRect(0, 0, pw, ph);
    const l = rasterize(text);
    // 한 줄로 들어가는 픽셀 크기 (예전 DOIT 글자 크기 정도가 최대)
    const cell = Math.min(1.35 * RES, (pw * 0.94) / l.w, (ph * 0.86) / l.h);
    const ox = (pw - l.w * cell) / 2;
    const oy = (ph - l.h * cell) / 2;
    // 바깥 번짐 → 유리관 색 → 밝은 심지
    pc.shadowColor = GLOW;
    pc.shadowBlur = cell * 2.2;
    pc.fillStyle = GLOW;
    for (const [x, y] of l.px) pc.fillRect(ox + x * cell + cell * 0.1, oy + y * cell + cell * 0.1, cell * 0.8, cell * 0.8);
    pc.shadowBlur = 0;
    pc.fillStyle = TUBE;
    for (const [x, y] of l.px) pc.fillRect(ox + x * cell + cell * 0.25, oy + y * cell + cell * 0.25, cell * 0.5, cell * 0.5);

    const t = tex.context;
    t.setTransform(1, 0, 0, 1, 0, 0);
    t.clearRect(0, 0, tex.width, tex.height);
    t.setTransform(OUT / RES, OUT / (2 * RES), 0, OUT / RES, OUT * (x0 - minX), OUT * (x0 / 2 - z1 - minY));
    t.drawImage(plane, 0, 0);
    tex.refresh();

    halo.clear();
    const cx = (x0 + x1) / 2;
    const cz = (z0 + z1) / 2;
    halo.fillStyle(0xff8a3c, 0.04).fillEllipse(cx, cx / 2 - cz, (x1 - x0) * 1.1, (z1 - z0) * 1.3);
  };

  // 전환: 부드럽게 어두워졌다가(0.9초) 새 문구가 천천히 밝아진다(1.2초). 켜질 때 살짝 한 번 떨린다.
  const FADE_OUT = 900;
  const FADE_IN = 1200;
  const ease = (t: number) => t * t * (3 - 2 * t);
  let shown = Math.floor(Date.now() / NEON_INTERVAL_MS);
  let switchAt = -1;
  draw(shown);

  const tick = () => {
    const now = Date.now();
    const slot = Math.floor(now / NEON_INTERVAL_MS);
    if (slot !== shown && switchAt < 0) switchAt = now;
    let alpha = 1;
    if (switchAt >= 0) {
      const e = now - switchAt;
      if (e < FADE_OUT) alpha = 1 - ease(e / FADE_OUT);
      else {
        if (shown !== slot) {
          shown = slot;
          draw(shown);
        }
        const k = Math.min(1, (e - FADE_OUT) / FADE_IN);
        alpha = ease(k) * (1 - 0.18 * Math.exp(-((k - 0.35) ** 2) / 0.004));
        if (k >= 1) switchAt = -1;
      }
    }
    img.setAlpha(alpha);
    halo.setAlpha(alpha);
  };
  scene.events.on(Phaser.Scenes.Events.UPDATE, tick);
  const off = () => scene.events.off(Phaser.Scenes.Events.UPDATE, tick);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, off);
  scene.events.once(Phaser.Scenes.Events.DESTROY, off);
}
