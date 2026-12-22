import { FieldValue, type Transaction } from 'firebase-admin/firestore';
import { CAFE_ID } from '@doit/shared';
import { callable, db, HttpsError } from './util';

/**
 * 반을 나누지 않고 모두 카페 하나에 들어온다.
 * 카페 문서의 memberUids 는 Firestore 규칙(classes 읽기)과 랭킹에 쓰인다.
 */
export function joinCafe(tx: Transaction, uid: string) {
  tx.set(db().doc(`classes/${CAFE_ID}`), { name: 'Doit 카페', memberUids: FieldValue.arrayUnion(uid) }, { merge: true });
  tx.update(db().doc(`users/${uid}`), { classId: CAFE_ID });
}

export const enterCafe = callable<'enterCafe'>(async (_data, uid) => {
  await db().runTransaction(async (tx) => {
    const user = await tx.get(db().doc(`users/${uid}`));
    if (!user.exists) throw new HttpsError('failed-precondition', '프로필을 먼저 만들어주세요.');
    joinCafe(tx, uid);
  });
  return { classId: CAFE_ID };
});
