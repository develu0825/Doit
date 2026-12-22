import { useMemo } from 'react';
import { DRINKS, LAPTOPS, type Desk } from '@doit/shared';
import { drinkPreviewPolys, laptopPreviewPolys } from '../game/world/deskItems';
import type { Poly } from '../game/voxel';
import { PolyCanvas } from './PolyCanvas';

/** 미리보기 한 칸: 복셀 그림 + 이름 */
function Tile({ polys, label, on, onClick }: { polys: Poly[]; label: string; on: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={on}
      className={`flex flex-col items-center gap-1 rounded-lg bg-black/20 px-1 pb-1.5 pt-1 transition ${on ? 'ring-2 ring-accent ring-offset-2 ring-offset-[#21170f]' : 'ring-1 ring-white/10 hover:ring-white/30'}`}
    >
      <PolyCanvas polys={polys} size={52} pad={0.08} />
      <span className={`w-full truncate text-center text-[10px] leading-tight ${on ? 'text-accent-soft' : 'text-muted'}`}>{label}</span>
    </button>
  );
}

/** 앉을 때 책상에 놓이는 노트북·음료 고르기 */
export function DeskPicker({ value, onChange }: { value: Desk; onChange: (d: Desk) => void }) {
  const laptops = useMemo(() => LAPTOPS.map((l) => ({ ...l, polys: laptopPreviewPolys(l.id) })), []);
  const drinks = useMemo(() => DRINKS.map((d) => ({ ...d, polys: drinkPreviewPolys(d.id) })), []);
  return (
    <div className="space-y-3">
      <div>
        <div className="label mb-1.5">노트북</div>
        <div className="grid grid-cols-4 gap-2">
          {laptops.map((l) => (
            <Tile key={l.id} polys={l.polys} label={l.label} on={value.laptop === l.id} onClick={() => onChange({ ...value, laptop: l.id })} />
          ))}
        </div>
      </div>
      <div>
        <div className="label mb-1.5">음료</div>
        <div className="grid grid-cols-4 gap-2">
          {drinks.map((d) => (
            <Tile key={d.id} polys={d.polys} label={d.label} on={value.drink === d.id} onClick={() => onChange({ ...value, drink: d.id })} />
          ))}
        </div>
      </div>
      <p className="text-[11px] text-dim">자리에 앉으면 책상 위에 놓여요. 다른 사람에게도 보여요.</p>
    </div>
  );
}
