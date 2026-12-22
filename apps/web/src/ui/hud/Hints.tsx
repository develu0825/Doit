import { gameEvents, useGameStore } from '../../stores/game';
import { useStudyStore } from '../../stores/study';
import { EMOTES } from '../../multiplayer/presence';

export function SeatHint() {
  const near = useGameStore((s) => s.nearSeatId);
  const seat = useGameStore((s) => s.seatId);
  const active = useStudyStore((s) => s.session?.status === 'active');
  if (!near || seat || active) return null;
  return (
    <button
      onClick={() => gameEvents.emit('sit')}
      className="rpg-btn pointer-events-auto absolute bottom-[230px] left-1/2 -translate-x-1/2 px-3 py-1.5 text-xs"
    >
      <kbd className="mr-1 border border-[#3b2a14] bg-white/50 px-1">E</kbd> 앉기
    </button>
  );
}

export function ControlsHint() {
  return (
    <div className="pointer-events-none absolute bottom-3 left-3 hidden text-[10px] leading-4 text-white/80 drop-shadow-[1px_1px_0_#000] md:block">
      WASD · 방향키 이동 &nbsp;|&nbsp; 클릭 이동 &nbsp;|&nbsp; E 앉기 &nbsp;|&nbsp; C 캐릭터 &nbsp;|&nbsp; 1~6 이모트 &nbsp;|&nbsp; 휠 · −/＋ 확대
    </div>
  );
}

export function EmoteBar({ onEmote }: { onEmote: (e: string) => void }) {
  return (
    <div className="rpg-window pointer-events-auto absolute bottom-9 left-3 flex gap-1 p-1.5">
      {EMOTES.map((e, i) => (
        <button key={e} onClick={() => onEmote(e)} className="rpg-slot h-9 w-9 justify-center p-0 text-lg" title={`${i + 1}`}>
          {e}
        </button>
      ))}
    </div>
  );
}
