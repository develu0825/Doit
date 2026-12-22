import { levelFromXp, normalizeAppearance } from '@doit/shared';
import { useAuthStore } from '../../stores/auth';
import { AvatarCanvas } from '../AvatarCanvas';
import { Bar } from '../rpg';

export function PlayerPlate({ onOpen }: { onOpen: () => void }) {
  const profile = useAuthStore((s) => s.profile);
  if (!profile) return null;
  const { xpInLevel, xpNeeded } = levelFromXp(profile.xp ?? 0);

  return (
    <button onClick={onOpen} className="rpg-window pointer-events-auto flex w-72 items-center gap-3 p-2.5 pb-3.5 text-left" title="캐릭터 창 (C)">
      <div className="relative shrink-0 border-2 border-[#3b2a14] bg-[radial-gradient(circle_at_50%_60%,#4a3d78,#1a1329)]">
        <AvatarCanvas appearance={normalizeAppearance(profile.appearance)} size={56} crop="head" />
        <span className="rpg-title absolute -bottom-3.5 left-1/2 -translate-x-1/2 px-1 py-0 text-[9px] leading-tight whitespace-nowrap">Lv.{profile.level}</span>
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between">
          <span className="truncate font-bold">{profile.name}</span>
          {profile.freePoints > 0 && <span className="rpg-blink text-[10px] text-gold">+{profile.freePoints} 포인트!</span>}
        </div>
        <div className="mt-1">
          <Bar value={xpInLevel} max={xpNeeded} label={`EXP ${xpInLevel} / ${xpNeeded}`} />
        </div>
        <div className="mt-1 flex gap-3 text-[11px] text-cream/80">
          <span>🪙 {Math.floor(profile.coins ?? 0).toLocaleString()}</span>
          <span>🔥 {profile.streak ?? 0}일 연속</span>
        </div>
      </div>
    </button>
  );
}
