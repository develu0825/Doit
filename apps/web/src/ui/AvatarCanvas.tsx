import { useEffect, useRef } from 'react';
import type { Appearance } from '@doit/shared';
import { avatarPolys, type Facing, type Pose } from '../game/avatar/model';

const hex = (c: number) => '#' + c.toString(16).padStart(6, '0');

/** 복셀 캐릭터를 canvas에 그린다 (게임과 같은 모델). crop='head'면 얼굴 초상화. */
export function AvatarCanvas({
  appearance,
  size,
  facing = 'pr',
  pose = 'stand',
  frame = 0,
  crop = 'full',
}: {
  appearance: Appearance;
  size: number;
  facing?: Facing;
  pose?: Pose;
  frame?: number;
  crop?: 'full' | 'head';
}) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const dpr = window.devicePixelRatio || 1;
    cv.width = size * dpr;
    cv.height = size * dpr;
    const ctx = cv.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);

    const polys = avatarPolys(appearance, facing, pose, frame);
    // 보이는 영역: 전신은 발~머리, 초상화는 어깨~머리
    const view = crop === 'head' ? { x0: -12, x1: 12, y0: -62, y1: -38 } : { x0: -22, x1: 22, y0: -64, y1: 6 };
    const s = size / Math.max(view.x1 - view.x0, view.y1 - view.y0);
    const ox = size / 2 - ((view.x0 + view.x1) / 2) * s;
    const oy = size / 2 - ((view.y0 + view.y1) / 2) * s;
    for (const p of polys) {
      ctx.fillStyle = hex(p.color);
      ctx.beginPath();
      p.pts.forEach(([x, y], i) => (i ? ctx.lineTo(x * s + ox, y * s + oy) : ctx.moveTo(x * s + ox, y * s + oy)));
      ctx.closePath();
      ctx.fill();
      // 면 사이 틈이 보이지 않게 같은 색으로 살짝 덧그린다
      ctx.strokeStyle = hex(p.color);
      ctx.lineWidth = 0.6;
      ctx.stroke();
    }
  }, [appearance, size, facing, pose, frame, crop]);

  return <canvas ref={ref} style={{ width: size, height: size, imageRendering: 'auto' }} />;
}
