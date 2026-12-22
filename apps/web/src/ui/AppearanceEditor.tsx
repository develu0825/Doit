import { HAIR_STYLES, PALETTES, type Appearance, type HairStyle, type PaletteKey } from '@doit/shared';

const PART_LABEL: Record<PaletteKey, string> = { skin: '피부', hair: '머리색', top: '상의', bottom: '하의', shoes: '신발' };
const HAIR_LABEL: Record<HairStyle, string> = { short: '짧은 머리', long: '긴 머리', spiky: '삐죽 머리', bob: '단발' };
const hex = (c: number) => '#' + c.toString(16).padStart(6, '0');

export function AppearanceEditor({ value, onChange }: { value: Appearance; onChange: (a: Appearance) => void }) {
  return (
    <div className="space-y-2.5 text-xs">
      <div>
        <div className="mb-1 text-cream/60">헤어스타일</div>
        <div className="grid grid-cols-4 gap-1">
          {HAIR_STYLES.map((h) => (
            <button key={h} onClick={() => onChange({ ...value, hairStyle: h })} className={`rpg-slot text-[11px] ${value.hairStyle === h ? 'on' : ''}`}>
              {HAIR_LABEL[h]}
            </button>
          ))}
        </div>
      </div>
      {(Object.keys(PALETTES) as PaletteKey[]).map((k) => (
        <div key={k}>
          <div className="mb-1 text-cream/60">{PART_LABEL[k]}</div>
          <div className="flex flex-wrap gap-1.5">
            {PALETTES[k].map((c, i) => (
              <button
                key={i}
                aria-label={`${PART_LABEL[k]} ${i + 1}`}
                onClick={() => onChange({ ...value, [k]: i })}
                className={`h-6 w-6 border-2 ${value[k] === i ? 'border-gold shadow-[0_0_8px_rgba(232,193,112,0.7)]' : 'border-[#3b2a14]'}`}
                style={{ background: hex(c) }}
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
