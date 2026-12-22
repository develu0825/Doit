import { create } from 'zustand';
import type { SessionSummary } from '@doit/shared';
import type { SessionDoc } from '../firebase/types';

interface StudyState {
  session: (SessionDoc & { id: string }) | null;
  focusCheckDue: boolean;
  busy: boolean;
  error: string | null;
  /** 방금 끝난 세션 요약 (결과 창) */
  result: SessionSummary | null;
  /**
   * 서버 답을 기다리는 동안 화면에 먼저 보여 줄 상태 (서버 함수가 처음 깨어날 때 2~3초 걸려서).
   * 답이 오면 지운다. at: 누른 시각
   */
  optimistic: { status: 'active' | 'paused'; at: number } | null;
}

export const useStudyStore = create<StudyState>(() => ({
  session: null,
  focusCheckDue: false,
  busy: false,
  error: null,
  result: null,
  optimistic: null,
}));
