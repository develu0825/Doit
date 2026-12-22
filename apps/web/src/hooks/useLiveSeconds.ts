import { HEARTBEAT_MAX_CREDIT_SEC } from '@doit/shared';
import { useStudyStore } from '../stores/study';
import { useNow } from './useNow';

/** 서버 확정 시간 + 마지막 heartbeat 이후 진행 중인 시간 (서버와 같은 90초 상한). */
export function useLiveSeconds() {
  const session = useStudyStore((s) => s.session);
  const now = useNow(session?.status === 'active');
  if (!session) return { sessionSec: 0, pendingSec: 0 };
  const pendingSec =
    session.status === 'active' ? Math.min(Math.max(0, (now - session.lastBeat.toMillis()) / 1000), HEARTBEAT_MAX_CREDIT_SEC) : 0;
  return { sessionSec: session.validSec + pendingSec, pendingSec };
}
