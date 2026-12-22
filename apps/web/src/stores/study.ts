import { create } from 'zustand';
import type { SessionDoc } from '../firebase/types';

interface StudyState {
  session: (SessionDoc & { id: string }) | null;
  focusCheckDue: boolean;
  busy: boolean;
  error: string | null;
}

export const useStudyStore = create<StudyState>(() => ({
  session: null,
  focusCheckDue: false,
  busy: false,
  error: null,
}));
