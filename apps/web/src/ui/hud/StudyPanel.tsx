import { useState } from 'react';
import { SUBJECTS, type Subject } from '@doit/shared';
import { call } from '../../firebase/api';
import { studyAction } from '../../hooks/useStudySession';
import { useLiveSeconds } from '../../hooks/useLiveSeconds';
import { useGameStore } from '../../stores/game';
import { useStudyStore } from '../../stores/study';
import { ZONE_NAMES } from '../../game/world/map';
import { formatDuration } from '../format';
import { Btn, Window } from '../rpg';

const PAUSE_TEXT = {
  user: '☕ 쉬는 중 (돌아다녀도 돼요)',
  hidden: '⚠ 다른 탭으로 나가서 멈췄어요',
  focus_missed: '⚠ 집중 체크를 놓쳐서 멈췄어요',
} as const;

export function StudyPanel() {
  const { session, busy, error } = useStudyStore();
  const seatId = useGameStore((s) => s.seatId);
  const zone = useGameStore((s) => s.zone);
  const [subject, setSubject] = useState<Subject>('math');
  const { sessionSec } = useLiveSeconds();

  if (!session) {
    return (
      <Window title="📜 공부 퀘스트" className="w-full max-w-md">
        <div className="grid grid-cols-6 gap-1.5">
          {(Object.keys(SUBJECTS) as Subject[]).map((s) => (
            <button key={s} onClick={() => setSubject(s)} className={`rpg-slot ${subject === s ? 'on' : ''}`}>
              <span className="text-xl leading-none">{SUBJECTS[s].icon}</span>
              <span className="text-[11px]">{SUBJECTS[s].label}</span>
            </button>
          ))}
        </div>
        <div className="mt-2 text-center text-[11px] text-cream/50">
          {seatId ? `📍 ${ZONE_NAMES[zone ?? ''] ?? '자리'}에 앉아 있어요` : '시작하면 가장 가까운 자리로 걸어가요'}
        </div>
        <Btn className="mt-2 w-full text-base" disabled={busy} onClick={() => studyAction(() => call('startSession', { subject }))}>
          ▶ 공부 시작
        </Btn>
        {error && <p className="mt-2 text-xs text-rose-300">{error}</p>}
      </Window>
    );
  }

  const sessionId = session.id;
  const active = session.status === 'active';

  return (
    <Window title={`${SUBJECTS[session.subject].icon} ${SUBJECTS[session.subject].label} 퀘스트`} className="w-full max-w-md">
      <div className={`text-center text-xs ${active ? 'text-emerald-300' : 'text-amber-300'}`}>
        {active ? '● 집중하는 중…' : PAUSE_TEXT[session.pauseReason ?? 'user']}
      </div>
      <div className={`pixel-shadow my-2 text-center font-[family-name:var(--font-pixel-big)] text-5xl tabular-nums ${active ? 'text-gold' : 'text-cream/40'}`}>
        {formatDuration(sessionSec)}
      </div>
      <div className="mb-3 flex justify-center gap-4 text-[11px] text-cream/70">
        <span>✨ EXP +{Math.floor(session.xpGained ?? 0)}</span>
        <span>🪙 +{Math.floor(session.coinsGained ?? 0)}</span>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {active ? (
          <Btn tone="blue" disabled={busy} onClick={() => studyAction(() => call('pauseSession', { sessionId, reason: 'user' }))}>
            ☕ 쉬기
          </Btn>
        ) : (
          <Btn disabled={busy} onClick={() => studyAction(() => call('resumeSession', { sessionId }))}>
            ▶ 다시 시작
          </Btn>
        )}
        <Btn
          tone="red"
          disabled={busy}
          onClick={() =>
            studyAction(async () => {
              const result = await call('endSession', { sessionId });
              useStudyStore.setState({ result });
            })
          }
        >
          🏁 끝내기
        </Btn>
      </div>
      {error && <p className="mt-2 text-xs text-rose-300">{error}</p>}
    </Window>
  );
}
