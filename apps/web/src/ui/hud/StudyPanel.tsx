import { useEffect, useState } from 'react';
import { CATEGORIES, TASK_TITLE_MAX, type Category } from '@doit/shared';
import { call } from '../../firebase/api';
import { askNotificationOnce, studyAction } from '../../hooks/useStudySession';
import { useLiveSeconds } from '../../hooks/useLiveSeconds';
import { useGameStore } from '../../stores/game';
import { useStudyStore } from '../../stores/study';
import { ZONE_NAMES } from '../../game/world/cafe';
import { formatDuration } from '../format';
import { CATEGORY_ICON, Icon } from '../Icon';
import { Button } from '../kit';

const hex = (c: number) => '#' + c.toString(16).padStart(6, '0');

/** 하단 작업 도크: 작업명 + 종류로 시작, 진행 중엔 타이머 */
export function StudyPanel() {
  const { session, busy, error } = useStudyStore();
  const seatId = useGameStore((s) => s.seatId);
  const zone = useGameStore((s) => s.zone);
  const [category, setCategory] = useState<Category>('dev');
  const [title, setTitle] = useState('');
  const [confirmEnd, setConfirmEnd] = useState(false);
  const { sessionSec } = useLiveSeconds();

  // 끝내기는 두 번 눌러야 한다 (실수로 끝내지 않게). 3초 지나면 원래대로.
  useEffect(() => {
    if (!confirmEnd) return;
    const t = setTimeout(() => setConfirmEnd(false), 3000);
    return () => clearTimeout(t);
  }, [confirmEnd]);

  if (!session) {
    const start = () => {
      askNotificationOnce();
      studyAction(() => call('startSession', { category, title: title.trim() || `${CATEGORIES[category].label} 작업` }));
    };
    return (
      <div className="panel pointer-events-auto w-full max-w-xl p-3">
        <div className="mb-2.5 flex flex-wrap gap-1.5">
          {(Object.keys(CATEGORIES) as Category[]).map((c) => (
            <button key={c} onClick={() => setCategory(c)} className={`chip ${category === c ? 'on' : ''}`}>
              <Icon name={CATEGORY_ICON[c]} size={14} />
              {CATEGORIES[c].label}
            </button>
          ))}
        </div>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            start();
          }}
        >
          <input
            className="input"
            maxLength={TASK_TITLE_MAX}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="지금 무슨 작업 해요? (예: Doit 로그인 구현)"
          />
          <Button type="submit" icon="play" disabled={busy}>
            시작
          </Button>
        </form>
        <div className="mt-2 flex items-center gap-1 text-[11px] text-dim">
          <Icon name="pin" size={12} />
          {seatId ? `${ZONE_NAMES[zone ?? ''] ?? '자리'}에 앉아 있어요` : '시작하면 가까운 빈자리로 가서 앉아요'}
        </div>
        {error && <p className="mt-1.5 text-xs text-bad">{error}</p>}
      </div>
    );
  }

  const sessionId = session.id;
  const active = session.status === 'active';
  const cat = CATEGORIES[session.category] ?? CATEGORIES.etc;

  return (
    <div className="panel pointer-events-auto w-full max-w-xl px-4 py-3">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 text-[11px]" style={{ color: hex(cat.color) }}>
            <Icon name={CATEGORY_ICON[session.category] ?? 'more'} size={13} />
            {cat.label}
            <span className="text-dim">·</span>
            <span className={active ? 'text-ok' : 'text-accent-soft'}>
              {active ? '작업 중' : session.pauseReason === 'focus_missed' ? '집중 체크를 놓쳐서 멈췄어요' : '쉬는 중'}
            </span>
          </div>
          <div className="truncate text-sm font-bold">{session.title}</div>
        </div>
        <div className="text-right">
          <div className={`font-[family-name:var(--font-pixel-big)] text-2xl tabular-nums ${active ? 'text-text' : 'text-dim'}`}>{formatDuration(sessionSec)}</div>
          <div className="flex justify-end gap-2 text-[11px] text-muted">
            <span className="flex items-center gap-0.5">
              <Icon name="sparkles" size={12} />
              {Math.floor(session.xpGained ?? 0)}
            </span>
            <span className="flex items-center gap-0.5">
              <Icon name="coins" size={12} />
              {Math.floor(session.coinsGained ?? 0)}
            </span>
          </div>
        </div>
        <div className="flex gap-1.5">
          <Button
            tone="danger"
            icon="flag"
            disabled={busy}
            className={confirmEnd ? 'pulse-soft' : ''}
            onClick={() => {
              if (!confirmEnd) return setConfirmEnd(true);
              setConfirmEnd(false);
              studyAction(async () => {
                const result = await call('endSession', { sessionId });
                useStudyStore.setState({ result });
              });
            }}
          >
            {confirmEnd ? '정말 끝내기' : '끝내기'}
          </Button>
          {active ? (
            <button className="icon-btn" title="쉬기" aria-label="쉬기" disabled={busy} onClick={() => studyAction(() => call('pauseSession', { sessionId }))}>
              <Icon name="pause" size={18} />
            </button>
          ) : (
            <button className="icon-btn text-accent-soft" title="다시 시작" aria-label="다시 시작" disabled={busy} onClick={() => studyAction(() => call('resumeSession', { sessionId }))}>
              <Icon name="play" size={18} />
            </button>
          )}
        </div>
      </div>
      {error && <p className="mt-1.5 text-xs text-bad">{error}</p>}
    </div>
  );
}
