import { gameEvents, useGameStore } from '../../stores/game';
import { useStudyStore } from '../../stores/study';
import { EMOTES } from '../../multiplayer/presence';

export function SeatHint() {
  const near = useGameStore((s) => s.nearSeatId);
  const seat = useGameStore((s) => s.seatId);
  const active = useStudyStore((s) => s.session?.status === 'active');
  if (!near || seat || active) return null;
  return (
    <button onClick={() => gameEvents.emit('sit')} className="chip panel pointer-events-auto absolute bottom-40 left-1/2 -translate-x-1/2">
      <kbd className="rounded bg-white/15 px-1.5 text-[11px] text-text">E</kbd>
      앉기
    </button>
  );
}

export function EmoteBar({ onEmote }: { onEmote: (e: string) => void }) {
  return (
    <div className="panel pointer-events-auto absolute bottom-4 left-4 hidden w-40 flex-wrap gap-1 p-2 lg:flex">
      <div className="label mb-0.5 w-full px-1">리액션</div>
      {EMOTES.map((e, i) => (
        <button key={e} onClick={() => onEmote(e)} className="rounded-md px-2 py-1 text-xs text-muted hover:bg-white/10 hover:text-text" title={`단축키 ${i + 1}`}>
          {e}
        </button>
      ))}
    </div>
  );
}
