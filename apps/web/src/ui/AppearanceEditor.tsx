import { HAIR_STYLES, PALETTES, type Appearance, type HairStyle, type PaletteKey } from '@doit/shared';

const PART_LABEL: Record<PaletteKey, string> = { skin: '피부', hair: '머리색', top: '상의', bottom: '하의', shoes: '신발' };
const HAIR_LABEL: Record<HairStyle, string> = { short: '짧은 머리', long: '긴 머리', spiky: '삐죽 머리', bob: '단발' };
const hex = (c: number) => '#' + c.toString(16).padStart(6, '0');

export function AppearanceEditor({ value, onChange }: { value: Appearance; onChange: (a: Appearance) => void }) {
  return (
    <div className="space-y-3">
      <div>
        <div className="label mb-1.5">헤어스타일</div>
        <div className="flex flex-wrap gap-1.5">
          {HAIR_STYLES.map((h) => (
            <button key={h} onClick={() => onChange({ ...value, hairStyle: h })} className={`chip ${value.hairStyle === h ? 'on' : ''}`}>
              {HAIR_LABEL[h]}
            </button>
          ))}
        </div>
      </div>
      {(Object.keys(PALETTES) as PaletteKey[]).map((k) => (
        <div key={k}>
          <div className="label mb-1.5">{PART_LABEL[k]}</div>
          <div className="flex flex-wrap gap-1.5">
            {PALETTES[k].map((c, i) => (
              <button
                key={i}
                aria-label={`${PART_LABEL[k]} ${i + 1}`}
                onClick={() => onChange({ ...value, [k]: i })}
                className={`h-6 w-6 rounded-md transition ${value[k] === i ? 'ring-2 ring-accent ring-offset-2 ring-offset-[#21170f]' : 'ring-1 ring-white/10 hover:ring-white/30'}`}
                style={{ background: hex(c) }}
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
