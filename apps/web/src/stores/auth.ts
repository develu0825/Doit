import { create } from 'zustand';
import type { ClassDoc, UserDoc } from '../firebase/types';

interface AuthState {
  status: 'loading' | 'signedOut' | 'signedIn';
  uid: string | null;
  /** undefined = 아직 로딩 중, null = 프로필 없음 */
  profile: UserDoc | null | undefined;
  clazz: (ClassDoc & { id: string }) | null;
}

export const useAuthStore = create<AuthState>(() => ({
  status: 'loading',
  uid: null,
  profile: undefined,
  clazz: null,
}));
