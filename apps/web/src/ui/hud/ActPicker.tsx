import { useEffect, useRef, useState } from 'react';
import { ACTS, actFits, liveAct, type ActId } from '@doit/shared';
import { postureOf, type Pose } from '../../game/avatar/model';
import { useGameStore } from '../../stores/game';

/** 동작 시작. 같은 동작을 다시 누르면 멈춘다. 자세가 안 맞으면(걷는 중, 앉아서 춤 등) 무시 */
export function startAct(a: ActId) {
  const g = useGameStore.getState();
  if (liveAct(g.act, Date.now()) === a) {
    useGameStore.setState({ act: null });
    return;
  }
  if (!actFits(a, postureOf(g.pos.pose))) return;
  useGameStore.setState({ act: { a, at: Date.now() } });
}

/** 지금 자세에서 할 수 있는 동작인지 (버튼을 흐리게 보여줄 때) */
// 걷는 중엔 멈추면 할 수 있으니 서 있는 걸로 본다
const usable = (a: ActId, pose: Pose) => actFits(a, pose === 'walk' ? 'stand' : postureOf(pose));

/** 채팅 버튼 옆 "T 동작" 버튼 + 위로 열리는 작은 목록. 1~6 은 말풍선, 7·8·9·0 은 동작 */
export function ActPicker() {
  const [open, setOpen] = useState(false);
  const pose = useGameStore((s) => s.pos.pose);
  const act = useGameStore((s) => s.act?.a ?? null);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.isComposing || e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || useGameStore.getState().typing) return;
      if (e.key === 't' || e.key === 'T' || e.key === 'ㅅ') setOpen((o) => !o);
      else if (e.key === 'Escape') setOpen(false);
      const def = ACTS.find((d) => d.key === e.key);
      if (def) {
        startAct(def.id);
        setOpen(false);
      }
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

  return (
    <div ref={root} className="pointer-events-auto relative">
      <button
        onClick={() => setOpen((o) => !o)}
        className={`w-fit rounded-[3px] px-2.5 py-1 text-xs outline-none ${open || act ? 'bg-[#2a1d14e6] text-[#ffba78]' : 'bg-[#21170f99] text-dim hover:text-muted'}`}
      >
        T 동작
      </button>
      {open && (
        <div className="panel absolute bottom-full left-0 mb-1.5 flex w-36 flex-col p-1">
          {ACTS.map((d) => {
            const can = usable(d.id, pose);
            const on = act === d.id;
            return (
              <button
                key={d.id}
                disabled={!can}
                title={can ? undefined : d.seated ? '지금은 할 수 없어요' : '일어서서 할 수 있어요'}
                onClick={() => {
                  startAct(d.id);
                  setOpen(false);
                }}
                className={`flex items-center justify-between rounded-md px-2.5 py-1.5 text-left text-[13px] outline-none transition-colors ${
                  on ? 'bg-[#ff8a4c26] text-[#ffba78]' : 'text-text hover:bg-white/5'
                } disabled:cursor-default disabled:text-dim disabled:hover:bg-transparent`}
              >
                <span>{d.label}</span>
                <span className="rounded-[3px] border border-line px-1 text-[10px] leading-4 text-dim">{d.key}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
