import { useEffect, useRef, useState } from 'react';
import { isCafeId } from '@doit/shared';
import { useAuthStore } from '../../stores/auth';
import { gameEvents, useGameStore } from '../../stores/game';

/** 갈 수 있는 곳: 광장(모든 반 공동), 우리 반 카페, 회의룸, 2층 라운지 */
const PLACES: { floor: 0 | 1 | 2 | 3; label: string; desc: string }[] = [
  { floor: 0, label: '광장', desc: '모든 반이 같이 쓰는 곳' },
  { floor: 1, label: '우리 반 카페', desc: '앉으면 작업 시작' },
  { floor: 3, label: '회의룸', desc: '카페 옆 방, 앉으면 작업' },
  { floor: 2, label: '2층 라운지', desc: '쉬는 곳' },
];

/** "P 이동" 버튼 + 위로 열리는 장소 목록. 고르면 로딩 화면을 거쳐 그곳으로 간다 */
export function WorldPicker() {
  const [open, setOpen] = useState(false);
  const floor = useGameStore((s) => s.floor);
  // 반이 정해지기 전엔 광장만
  const hasClass = useAuthStore((s) => isCafeId(s.profile?.classId));
  const visiting = useGameStore((s) => s.visitCafe);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.isComposing || e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || useGameStore.getState().typing) return;
      if (e.key === 'p' || e.key === 'P' || e.key === 'ㅔ') setOpen((o) => !o);
      else if (e.key === 'Escape') setOpen(false);
    };
    const onDown = (e: PointerEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onDown);
    };
  }, []);

  const go = (to: 0 | 1 | 2 | 3) => {
    setOpen(false);
    const g = useGameStore.getState();
    if (g.traveling) return;
    // "우리 반 카페"를 고르면 다른 반 방문(어드민)은 끝난다
    if (to === 1 && g.visitCafe) {
      // 카페 지도는 반마다 같아서, 같은 층이면 방(접속자·채팅)만 우리 반으로 바꾸면 된다
      useGameStore.setState({ visitCafe: null, ...(g.floor === 1 ? { traveling: '우리 반 카페' } : {}) });
      if (g.floor === 1) {
        setTimeout(() => useGameStore.setState({ traveling: null }), 700);
        return;
      }
    }
    if (to !== g.floor) gameEvents.emit('travel', to);
  };

  return (
    <div ref={root} className="pointer-events-auto relative">
      <button
        onClick={() => setOpen((o) => !o)}
        className={`w-fit rounded-[3px] px-2.5 py-1 text-xs outline-none ${open ? 'bg-[#2a1d14e6] text-[#ffba78]' : 'bg-[#21170f99] text-dim hover:text-muted'}`}
      >
        P 이동
      </button>
      {open && (
        <div className="panel absolute bottom-full left-0 mb-1.5 flex w-48 flex-col p-1">
          {PLACES.map((p) => {
            const here = p.floor === floor && !(p.floor === 1 && visiting);
            const locked = p.floor !== 0 && !hasClass;
            return (
              <button
                key={p.floor}
                disabled={here || locked}
                title={locked ? '어드민이 반을 정해 주면 갈 수 있어요' : undefined}
                onClick={() => go(p.floor)}
                className="flex flex-col items-start rounded-md px-2.5 py-1.5 text-left outline-none transition-colors hover:bg-white/5 disabled:cursor-default disabled:hover:bg-transparent"
              >
                <span className={`text-[13px] ${here ? 'text-[#ffba78]' : 'text-text'}`}>
                  {p.label}
                  {here && <span className="ml-1.5 text-[10px] text-dim">지금 여기</span>}
                </span>
                <span className="text-[10px] text-dim">{locked ? '반이 정해지면 열려요' : p.desc}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** 장소를 옮기는 동안 덮는 로딩 화면 */
export function TravelOverlay() {
  const to = useGameStore((s) => s.traveling);
  const [shown, setShown] = useState<string | null>(null);
  useEffect(() => {
    if (to) setShown(to);
  }, [to]);
  return (
    <div
      className={`pointer-events-none fixed inset-0 z-[90] grid place-items-center bg-[#0f0907] transition-opacity duration-300 ${to ? 'opacity-100' : 'opacity-0'}`}
      onTransitionEnd={() => !to && setShown(null)}
    >
      {shown && (
        <div className="flex flex-col items-center gap-3">
          <img src="/icon.svg" alt="" className="pulse-soft h-14 w-14" />
          <div className="text-sm text-text">{shown}(으)로 가는 중</div>
          <div className="h-1 w-40 overflow-hidden rounded-full bg-white/10">
            <div className="travel-bar h-full w-1/3 rounded-full bg-[#ffba78]" />
          </div>
        </div>
      )}
    </div>
  );
}
