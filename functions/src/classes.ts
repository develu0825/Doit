import { FieldValue, type Transaction } from 'firebase-admin/firestore';
import { cafeOf, isCafeId, type CafeId } from '@doit/shared';
import { callable, db, HttpsError } from './util';

/**
 * 반(2학년 1·2·3·4반)마다 카페가 따로 있다. 반은 어드민만 정한다 (정해지기 전엔 광장만).
 * 반 문서 classes/{id} 의 memberUids 는 Firestore 규칙(classes 읽기)과 인원 목록에 쓰인다.
 * 어드민 목록: config/admins { uids: string[] } (콘솔이나 관리 스크립트로만 바꾼다)
 */

/** 반 문서에 멤버로 넣는다 (없으면 만든다). 쓰기만 하므로 트랜잭션의 읽기 뒤에 부른다 */
export function addMember(tx: Transaction, classId: CafeId, uid: string) {
  tx.set(db().doc(`classes/${classId}`), { name: cafeOf(classId)!.name, memberUids: FieldValue.arrayUnion(uid) }, { merge: true });
}

export async function isAdmin(uid: string) {
  const snap = await db().doc('config/admins').get();
  const uids = snap.get('uids') as unknown;
  return Array.isArray(uids) && uids.includes(uid);
}

/** 어드민이 누군가의 반을 정하거나 뺀다. 예전 반 문서에서 빠지고 새 반 멤버가 된다 */
export const setUserClass = callable<'setUserClass'>(async (data, adminUid) => {
  if (!(await isAdmin(adminUid))) throw new HttpsError('permission-denied', '어드민만 반을 정할 수 있어요.');
  if (typeof data.uid !== 'string' || !data.uid || data.uid.includes('/')) throw new HttpsError('invalid-argument', '사람을 골라 주세요.');
  const classId = data.classId === null ? null : isCafeId(data.classId) ? data.classId : null;
  if (data.classId !== null && !classId) throw new HttpsError('invalid-argument', '반을 골라 주세요.');
  await db().runTransaction(async (tx) => {
    // 읽기
    const userRef = db().doc(`users/${data.uid}`);
    const user = await tx.get(userRef);
    if (!user.exists) throw new HttpsError('not-found', '없는 사람이에요.');
    const old = user.get('classId') as unknown;
    const oldRef = typeof old === 'string' && old && !old.includes('/') && old !== classId ? db().doc(`classes/${old}`) : null;
    const oldSnap = oldRef ? await tx.get(oldRef) : null;
    // 쓰기
    if (oldSnap?.exists) tx.update(oldSnap.ref, { memberUids: FieldValue.arrayRemove(data.uid) });
    if (classId) addMember(tx, classId, data.uid);
    tx.update(userRef, { classId });
  });
  return { ok: true };
});
