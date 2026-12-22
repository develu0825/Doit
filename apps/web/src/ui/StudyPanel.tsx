import { useState } from 'react';
import { HEARTBEAT_MAX_CREDIT_SEC, SUBJECTS, type Subject } from '@doit/shared';
import { call } from '../firebase/api';
import { studyAction } from '../hooks/useStudySession';
import { useNow } from '../hooks/useNow';
import { useStudyStore } from '../stores/study';
import { Button, Card } from './Card';
import { formatDuration } from './format';

const PAUSE_TEXT = {
  user: '쉬는 중',
  hidden: '다른 탭으로 나가서 멈췄어요',
  focus_missed: '집중 체크를 놓쳐서 멈췄어요',
} as const;

/** 서버 확정 시간 + 마지막 heartbeat 이후 진행 중인 시간 (서버와 같은 90초 상한). */
export function useLiveSeconds() {
  const session = useStudyStore((s) => s.session);
  const now = useNow(session?.status === 'active');
  if (!session) return { sessionSec: 0, pendingSec: 0 };
  const pendingSec =
    session.status === 'active'
      ? Math.min(Math.max(0, (now - session.lastBeat.toMillis()) / 1000), HEARTBEAT_MAX_CREDIT_SEC)
      : 0;
  return { sessionSec: session.validSec + pendingSec, pendingSec };
}

export function StudyPanel() {
  const { session, busy, error } = useStudyStore();
  const [subject, setSubject] = useState<Subject>('math');
  const { sessionSec } = useLiveSeconds();

  if (!session) {
    return (
      <Card className="w-full max-w-md">
        <div className="mb-3 text-sm text-white/60">무슨 공부 할까?</div>
        <div className="mb-4 grid grid-cols-3 gap-2">
          {(Object.keys(SUBJECTS) as Subject[]).map((s) => (
            <button
              key={s}
              onClick={() => setSubject(s)}
              className={`rounded-xl py-2 text-sm font-semibold transition ${
                subject === s ? 'bg-violet-500' : 'bg-white/5 hover:bg-white/10'
              }`}
            >
              {SUBJECTS[s].label}
            </button>
          ))}
        </div>
        <Button className="w-full" disabled={busy} onClick={() => studyAction(() => call('startSession', { subject }))}>
          공부 시작
        </Button>
        {error && <p className="mt-2 text-sm text-rose-400">{error}</p>}
      </Card>
    );
  }

  const sessionId = session.id;
  const active = session.status === 'active';

  return (
    <Card className="w-full max-w-md">
      <div className="flex items-center justify-between text-sm">
        <span className="rounded-full bg-violet-500/20 px-2.5 py-0.5 font-semibold text-violet-300">
          {SUBJECTS[session.subject].label}
        </span>
        <span className={active ? 'text-emerald-400' : 'text-amber-300'}>
          {active ? '● 공부 중' : PAUSE_TEXT[session.pauseReason ?? 'user']}
        </span>
      </div>
      <div className={`my-3 text-center font-mono text-5xl font-bold tabular-nums ${active ? '' : 'text-white/50'}`}>
        {formatDuration(sessionSec)}
      </div>
      <div className="grid grid-cols-2 gap-2">
        {active ? (
          <Button variant="ghost" disabled={busy} onClick={() => studyAction(() => call('pauseSession', { sessionId, reason: 'user' }))}>
            쉬기
          </Button>
        ) : (
          <Button disabled={busy} onClick={() => studyAction(() => call('resumeSession', { sessionId }))}>
            다시 시작
          </Button>
        )}
        <Button variant="danger" disabled={busy} onClick={() => studyAction(() => call('endSession', { sessionId }))}>
          끝내기
        </Button>
      </div>
      {error && <p className="mt-2 text-sm text-rose-400">{error}</p>}
    </Card>
  );
}
