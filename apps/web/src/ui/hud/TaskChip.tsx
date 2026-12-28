import { useEffect, useRef, useState } from 'react';
import { CATEGORIES, TASK_TITLE_MAX, type Category } from '@doit/shared';
import { call, errorMessage } from '../../firebase/api';
import { useGameStore } from '../../stores/game';
import { useStudyStore } from '../../stores/study';
import { saveTask, useTaskStore } from '../../stores/task';

const hex = (c: number) => '#' + c.toString(16).padStart(6, '0');

/**
 * 타이머 위: 지금 하는 작업 (종류 · 이름). 누르면 바꾼다.
 * 작업 중이면 진행 중인 세션도 바로 바꾸고 (머리 위 말풍선·인원 목록에 보인다), 다음에 앉을 때도 이걸로 시작한다
 */
export function TaskChip() {
  const task = useTaskStore();
  const session = useStudyStore((s) => s.session);
  // 작업 중이면 세션에 적힌 게 지금 하는 일
  const shown = session && session.status !== 'done' ? { category: session.category, title: session.title } : task;
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState<Category>(shown.category);
  const [title, setTitle] = useState(shown.title);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);

  // 여는 동안은 키보드로 캐릭터가 움직이지 않게
  useEffect(() => {
    if (!open) return;
    useGameStore.setState({ typing: true });
    requestAnimationFrame(() => input.current?.select());
    const onDown = (e: PointerEvent) => box.current && !box.current.contains(e.target as Node) && setOpen(false);
    window.addEventListener('pointerdown', onDown);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      useGameStore.setState({ typing: false });
    };
  }, [open]);

  const start = () => {
    setCategory(shown.category);
    setTitle(shown.title);
    setError(null);
    setOpen(true);
  };

  const save = async () => {
    const t = title.replace(/\s+/g, ' ').trim().slice(0, TASK_TITLE_MAX);
    if (!t || busy) return;
    setBusy(true);
    setError(null);
    try {
      if (session && session.status !== 'done') await call('setSessionTask', { sessionId: session.id, category, title: t });
      saveTask({ category, title: t });
      setOpen(false);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div ref={box} className="pointer-events-auto relative">
      <button
        onClick={() => (open ? setOpen(false) : start())}
        title="지금 하는 작업 바꾸기"
        className="flex max-w-[min(92vw,420px)] items-center gap-1.5 rounded-full bg-[#21170fcc] px-3 py-1 text-xs text-muted outline-none hover:text-text"
      >
        <i className="h-2 w-2 shrink-0 rounded-full" style={{ background: hex(CATEGORIES[shown.category].color) }} />
        <span className="shrink-0">{CATEGORIES[shown.category].label}</span>
        <span className="text-dim">·</span>
        <span className="truncate text-text">{shown.title}</span>
        <span className="shrink-0 text-[10px] text-dim">바꾸기</span>
      </button>
      {open && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
          className="panel pop-in absolute bottom-full left-1/2 mb-2 w-[min(88vw,320px)] -translate-x-1/2 px-3.5 py-3"
        >
          <div className="mb-2 text-xs text-muted">지금 하는 작업</div>
          <div className="mb-2.5 flex flex-wrap gap-1">
            {(Object.keys(CATEGORIES) as Category[]).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCategory(c)}
                className={`flex items-center gap-1 rounded-[5px] px-2 py-1 text-xs outline-none ${c === category ? 'bg-white/10 text-text' : 'text-dim hover:text-muted'}`}
              >
                <i className="h-1.5 w-1.5 rounded-full" style={{ background: hex(CATEGORIES[c].color) }} />
                {CATEGORIES[c].label}
              </button>
            ))}
          </div>
          <div className="flex gap-1.5">
            <input
              ref={input}
              value={title}
              maxLength={TASK_TITLE_MAX}
              onChange={(e) => setTitle(e.target.value)}
              onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}
              placeholder="예: 정보처리기능사 필기, Doit 로그인 구현"
              className="input min-w-0 flex-1 py-1.5 text-sm"
            />
            <button
              type="submit"
              disabled={!title.trim() || busy}
              className="shrink-0 rounded-md bg-[#ffba78] px-3 text-xs text-[#2a1c12] outline-none hover:brightness-110 disabled:opacity-40"
            >
              저장
            </button>
          </div>
          <p className="mt-1.5 text-[11px] text-dim">
            {session && session.status !== 'done' ? '지금 작업에 바로 적용돼요. 스탯은 고른 종류로 쌓여요.' : '다음에 앉으면 이 작업으로 시작해요.'}
          </p>
          {error && <p className="mt-1 text-[11px] text-bad">{error}</p>}
        </form>
      )}
    </div>
  );
}
