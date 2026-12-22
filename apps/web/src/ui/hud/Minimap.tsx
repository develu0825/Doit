import { useEffect, useMemo, useRef } from 'react';
import { buildSeoul, MAP_COLS, MAP_ROWS } from '../../game/world/map';
import { TILE_COLOR } from '../../game/world/palette';
import { useGameStore } from '../../stores/game';

const S = 3; // 타일당 픽셀
const hex = (c: number) => '#' + c.toString(16).padStart(6, '0');

/** 위에서 내려다본(정사각) 미니맵 + 내 위치 */
export function Minimap() {
  const map = useMemo(() => buildSeoul(), []);
  const base = useRef<HTMLCanvasElement>(null);
  const player = useGameStore((s) => s.player);

  useEffect(() => {
    const ctx = base.current?.getContext('2d');
    if (!ctx) return;
    for (let r = 0; r < MAP_ROWS; r++)
      for (let c = 0; c < MAP_COLS; c++) {
        ctx.fillStyle = hex(TILE_COLOR[map.tiles[r]![c]!]);
        ctx.fillRect(c * S, r * S, S, S);
      }
    ctx.fillStyle = '#5a5070';
    for (const b of map.buildings) ctx.fillRect(b.col * S, b.row * S, b.w * S, b.d * S);
    ctx.strokeStyle = '#2a1f12';
    for (const rm of map.rooms) ctx.strokeRect(rm.col * S + 0.5, rm.row * S + 0.5, rm.w * S - 1, rm.d * S - 1);
    ctx.fillStyle = '#ffe27a';
    for (const s of map.seats) ctx.fillRect(s.col * S + 1, s.row * S + 1, 1, 1);
  }, [map]);

  return (
    <div className="rpg-window pointer-events-auto p-1.5">
      {/* 게임 화면과 같은 방향이 되도록 45도 돌리고 납작하게 */}
      <div className="relative grid h-[120px] w-[200px] place-items-center overflow-hidden bg-[#0c0814]">
        <div style={{ transform: 'scaleY(0.5) rotate(45deg)' }} className="relative">
          <canvas ref={base} width={MAP_COLS * S} height={MAP_ROWS * S} style={{ imageRendering: 'pixelated' }} />
          <div
            className="absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-rose-500 shadow-[0_0_6px_#f43f5e] ring-2 ring-white"
            style={{ left: (player.col + 0.5) * S, top: (player.row + 0.5) * S }}
          />
        </div>
      </div>
    </div>
  );
}
