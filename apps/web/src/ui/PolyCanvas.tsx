import { useEffect, useRef } from 'react';
import type { Poly } from '../game/voxel';

const hex = (c: number) => '#' + c.toString(16).padStart(6, '0');

/** 폴리곤 목록을 canvas에 그린다. view 를 안 주면 폴리곤 범위에 맞춘다. */
export function PolyCanvas({
  polys,
  size,
  view,
  pad = 0.1,
}: {
  polys: Poly[];
  size: number;
  view?: { x0: number; x1: number; y0: number; y1: number };
  pad?: number;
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
    if (!polys.length) return;

    let v = view;
    if (!v) {
      const xs = polys.flatMap((p) => p.pts.map((q) => q[0]));
      const ys = polys.flatMap((p) => p.pts.map((q) => q[1]));
      v = { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
    }
    const span = Math.max(v.x1 - v.x0, v.y1 - v.y0) * (1 + pad * 2);
    const s = size / span;
    const ox = size / 2 - ((v.x0 + v.x1) / 2) * s;
    const oy = size / 2 - ((v.y0 + v.y1) / 2) * s;
    for (const p of polys) {
      if (Array.isArray(p.alpha)) continue; // 그림자 등은 미리보기에서 생략
      ctx.globalAlpha = (p.alpha as number | undefined) ?? 1;
      ctx.fillStyle = hex(p.color);
      ctx.strokeStyle = hex(p.color);
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      p.pts.forEach(([x, y], i) => (i ? ctx.lineTo(x * s + ox, y * s + oy) : ctx.moveTo(x * s + ox, y * s + oy)));
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }, [polys, size, view, pad]);

  return <canvas ref={ref} style={{ width: size, height: size }} />;
}
