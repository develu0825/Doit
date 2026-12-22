import { FieldValue, type Transaction } from 'firebase-admin/firestore';
import { cafeOf, isCafeId, type CafeId } from '@doit/shared';
import { callable, db, HttpsError } from './util';

/**
 * 반(2학년 1·2·3·4반)마다 카페가 따로 있다.
 * 반 문서 classes/{id} 의 memberUids 는 Firestore 규칙(classes 읽기)과 인원 목록에 쓰인다.
 */

/** 반 id 검사. 모르는 값이면 거부한다 */
export function requireCafeId(v: unknown): CafeId {
  if (!isCafeId(v)) throw new HttpsError('invalid-argument', '반을 골라 주세요.');
  return v;
}

/** 반 문서에 멤버로 넣는다 (없으면 만든다). 쓰기만 하므로 트랜잭션의 읽기 뒤에 부른다 */
export function addMember(tx: Transaction, classId: CafeId, uid: string) {
  tx.set(db().doc(`classes/${classId}`), { name: cafeOf(classId)!.name, memberUids: FieldValue.arrayUnion(uid) }, { merge: true });
}

/** 반 고르기·바꾸기. 예전 반 문서가 있으면 거기서 빠지고 새 반 멤버가 된다. 같은 반을 다시 골라도 괜찮다 */
export const enterCafe = callable<'enterCafe'>(async (data, uid) => {
  const classId = requireCafeId(data.classId);
  await db().runTransaction(async (tx) => {
    // 읽기
    const userRef = db().doc(`users/${uid}`);
    const user = await tx.get(userRef);
    if (!user.exists) throw new HttpsError('failed-precondition', '프로필을 먼저 만들어주세요.');
    const old = user.get('classId') as unknown;
    const oldRef = typeof old === 'string' && old && !old.includes('/') && old !== classId ? db().doc(`classes/${old}`) : null;
    const oldSnap = oldRef ? await tx.get(oldRef) : null;
    // 쓰기
    if (oldSnap?.exists) tx.update(oldSnap.ref, { memberUids: FieldValue.arrayRemove(uid) });
    addMember(tx, classId, uid);
    tx.update(userRef, { classId });
  });
  return { classId };
});
