import { create } from 'zustand';
import type { ClassDoc, UserDoc } from '../firebase/types';

interface AuthState {
  status: 'loading' | 'signedOut' | 'signedIn';
  uid: string | null;
  /** undefined = 아직 로딩 중, null = 프로필 없음 */
  profile: UserDoc | null | undefined;
  clazz: (ClassDoc & { id: string }) | null;
  /** 어드민(config/admins)인지: 반 정하기·계정 지우기·다른 반 들어가기 */
  admin: boolean;
}

export const useAuthStore = create<AuthState>(() => ({
  status: 'loading',
  uid: null,
  profile: undefined,
  clazz: null,
  admin: false,
}));
