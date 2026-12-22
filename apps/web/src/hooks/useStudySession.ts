import { useEffect } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { HEARTBEAT_INTERVAL_SEC } from '@doit/shared';
import { db } from '../firebase/client';
import { call, errorMessage } from '../firebase/api';
import type { SessionDoc } from '../firebase/types';
import { useAuthStore } from '../stores/auth';
import { useStudyStore } from '../stores/study';

/**
 * 활성 세션을 구독하고, 작업 중이면 heartbeat를 보낸다.
 * IDE로 넘어가도 멈추지 않는다. 대신 집중 체크가 오면 브라우저 알림 + 탭 제목으로 알려준다.
 */
export function useStudySession() {
  const sessionId = useAuthStore((s) => s.profile?.activeSessionId ?? null);
  const status = useStudyStore((s) => s.session?.status);
  const focusDue = useStudyStore((s) => s.focusCheckDue);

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
    return () => clearInterval(timer);
  }, [sessionId, status]);

  // 집중 체크 알림
  useEffect(() => {
    if (!focusDue) return;
    const original = document.title;
    let on = false;
    const flash = setInterval(() => {
      on = !on;
      document.title = on ? '[확인 필요] 아직 작업 중이에요?' : original;
    }, 1000);
    if (document.visibilityState === 'hidden' && 'Notification' in window && Notification.permission === 'granted') {
      const n = new Notification('Doit', { body: '아직 작업 중이에요? 5분 안에 눌러주세요.', icon: '/icon-192.png', tag: 'focus-check' });
      n.onclick = () => window.focus();
    }
    return () => {
      clearInterval(flash);
      document.title = original;
    };
  }, [focusDue]);
}

/** 작업 시작 시 알림 권한을 한 번 물어본다 (집중 체크용) */
export function askNotificationOnce() {
  if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission().catch(() => {});
}

/**
 * 버튼 액션 공통 처리: busy 표시 + 에러 메시지.
 * optimistic 을 주면 서버 답을 기다리지 않고 타이머를 먼저 그 상태로 보여 준다 (실패하면 되돌림).
 */
export async function studyAction(fn: () => Promise<unknown>, optimistic?: 'active' | 'paused') {
  useStudyStore.setState({ busy: true, error: null, ...(optimistic ? { optimistic: { status: optimistic, at: Date.now() } } : {}) });
  try {
    await fn();
  } catch (e) {
    useStudyStore.setState({ error: errorMessage(e), optimistic: null });
  } finally {
    useStudyStore.setState({ busy: false });
    // 세션 문서 변경이 응답보다 살짝 늦게 올 수 있어서 잠깐 뒤에 지운다
    if (optimistic) setTimeout(() => useStudyStore.setState({ optimistic: null }), 1200);
  }
}
