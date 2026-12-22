import { useState } from 'react';
import { Icon, type IconName } from '../Icon';

const HELP = ['WASD / 방향키: 이동', '바닥·의자 클릭: 걸어가기', 'E: 근처 자리에 앉기', 'C: 캐릭터, B: 상점', '1~6: 리액션'];

export function MenuBar({ onCharacter, onShop }: { onCharacter: () => void; onShop: () => void }) {
  const [help, setHelp] = useState(false);
  const items: { icon: IconName; label: string; onClick: () => void }[] = [
    { icon: 'user', label: '캐릭터 (C)', onClick: onCharacter },
    { icon: 'bag', label: '상점 (B)', onClick: onShop },
  ];
  return (
    <div className="pointer-events-auto relative mt-2 flex gap-1.5">
      {items.map((i) => (
        <button key={i.label} onClick={i.onClick} className="icon-btn panel" title={i.label} aria-label={i.label}>
          <Icon name={i.icon} size={18} />
        </button>
      ))}
      <button onClick={() => setHelp((h) => !h)} className="icon-btn panel" title="조작법" aria-label="조작법">
        <span className="font-bold">?</span>
      </button>
      {help && (
        <div className="panel absolute top-11 left-0 w-52 p-3 text-xs leading-6 text-muted">
          {HELP.map((h) => (
            <div key={h}>{h}</div>
          ))}
        </div>
      )}
    </div>
  );
}
