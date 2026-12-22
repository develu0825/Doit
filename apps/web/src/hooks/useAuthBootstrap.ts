import { useEffect } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import { auth, db } from '../firebase/client';
import type { ClassDoc, UserDoc } from '../firebase/types';
import { useAuthStore } from '../stores/auth';

/** 로그인 → users/{uid} → classes/{classId} 를 차례로 구독해서 auth 스토어를 채운다. */
export function useAuthBootstrap() {
  const uid = useAuthStore((s) => s.uid);
  const classId = useAuthStore((s) => s.profile?.classId ?? null);

  useEffect(
    () =>
      onAuthStateChanged(auth, (u) => {
        useAuthStore.setState(
          u ? { status: 'signedIn', uid: u.uid, profile: undefined } : { status: 'signedOut', uid: null, profile: undefined, clazz: null },
        );
      }),
    [],
  );

  // 어드민인지 (config/admins 의 uids). 반 정하기·계정 지우기·다른 반 들어가기에 쓴다
  useEffect(() => {
    if (!uid) return;
    return onSnapshot(
      doc(db, 'config', 'admins'),
      (snap) => useAuthStore.setState({ admin: ((snap.get('uids') as string[] | undefined) ?? []).includes(uid) }),
      () => useAuthStore.setState({ admin: false }),
    );
  }, [uid]);

  useEffect(() => {
    if (!uid) return;
    return onSnapshot(doc(db, 'users', uid), (snap) => {
      useAuthStore.setState({ profile: snap.exists() ? (snap.data() as UserDoc) : null });
    });
  }, [uid]);

  useEffect(() => {
    if (!classId) {
      useAuthStore.setState({ clazz: null });
      return;
    }
    return onSnapshot(doc(db, 'classes', classId), (snap) => {
      useAuthStore.setState({ clazz: snap.exists() ? { id: snap.id, ...(snap.data() as ClassDoc) } : null });
    });
  }, [classId]);
}
