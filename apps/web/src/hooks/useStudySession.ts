import { useEffect } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { HEARTBEAT_INTERVAL_SEC } from '@doit/shared';
import { db } from '../firebase/client';
import { call, errorMessage } from '../firebase/api';
import type { SessionDoc } from '../firebase/types';
import { useAuthStore } from '../stores/auth';
import { useStudyStore } from '../stores/study';

/**
 * 활성 세션을 구독하고, 공부 중이면 heartbeat를 보낸다.
 * 탭을 벗어나면 바로 일시정지한다 (돌아오면 직접 재개).
 */
export function useStudySession() {
  const sessionId = useAuthStore((s) => s.profile?.activeSessionId ?? null);
  const status = useStudyStore((s) => s.session?.status);

  useEffect(() => {
    if (!sessionId) {
      useStudyStore.setState({ session: null, focusCheckDue: false });
      return;
    }
    return onSnapshot(doc(db, 'sessions', sessionId), (snap) => {
      useStudyStore.setState({ session: snap.exists() ? { id: snap.id, ...(snap.data() as SessionDoc) } : null });
    });
  }, [sessionId]);

  useEffect(() => {
    if (!sessionId || status !== 'active') return;

    const beat = async () => {
      try {
        const res = await call('heartbeat', { sessionId });
        useStudyStore.setState({ focusCheckDue: res.focusCheckDue });
      } catch (e) {
        useStudyStore.setState({ error: errorMessage(e) });
      }
    };
    const timer = setInterval(beat, HEARTBEAT_INTERVAL_SEC * 1000);

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        call('pauseSession', { sessionId, reason: 'hidden' }).catch(() => {});
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [sessionId, status]);
}

/** 버튼 액션 공통 처리: busy 표시 + 에러 메시지. */
export async function studyAction(fn: () => Promise<unknown>) {
  useStudyStore.setState({ busy: true, error: null });
  try {
    await fn();
  } catch (e) {
    useStudyStore.setState({ error: errorMessage(e) });
  } finally {
    useStudyStore.setState({ busy: false });
  }
}
