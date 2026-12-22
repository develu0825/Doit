import { gameEvents, useGameStore } from '../../stores/game';
import { useStudyStore } from '../../stores/study';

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
      WASD · 방향키 이동 &nbsp;|&nbsp; 클릭 이동 &nbsp;|&nbsp; E 앉기 &nbsp;|&nbsp; 휠 확대
    </div>
  );
}
