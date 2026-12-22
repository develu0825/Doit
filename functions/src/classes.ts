import { getAuth } from 'firebase-admin/auth';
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

/**
 * 어드민이 계정 하나를 지운다 (중복 가입 정리). 프로필, 닉네임·외형 선점, 반 멤버 목록, 로그인 계정.
 * 작업 기록(sessions, dailyStats)은 남긴다. 자기 자신은 못 지운다.
 */
export const deleteUserAccount = callable<'deleteUserAccount'>(async (data, adminUid) => {
  if (!(await isAdmin(adminUid))) throw new HttpsError('permission-denied', '어드민만 계정을 지울 수 있어요.');
  const uid = data.uid;
  if (typeof uid !== 'string' || !uid || uid.includes('/')) throw new HttpsError('invalid-argument', '사람을 골라 주세요.');
  if (uid === adminUid) throw new HttpsError('failed-precondition', '자기 계정은 지울 수 없어요.');
  const userRef = db().doc(`users/${uid}`);
  const user = await userRef.get();
  if (!user.exists) throw new HttpsError('not-found', '없는 사람이에요.');
  const claims = [...(await db().collection('names').where('uid', '==', uid).get()).docs, ...(await db().collection('looks').where('uid', '==', uid).get()).docs];
  const batch = db().batch();
  for (const c of claims) batch.delete(c.ref);
  const classId = user.get('classId') as unknown;
  if (typeof classId === 'string' && classId && !classId.includes('/')) {
    const cls = db().doc(`classes/${classId}`);
    if ((await cls.get()).exists) batch.update(cls, { memberUids: FieldValue.arrayRemove(uid) });
  }
  batch.delete(userRef);
  await batch.commit();
  await getAuth()
    .deleteUser(uid)
    .catch(() => null);
  return { ok: true };
});
