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
}

export const useStudyStore = create<StudyState>(() => ({
  session: null,
  focusCheckDue: false,
  busy: false,
  error: null,
  result: null,
}));
