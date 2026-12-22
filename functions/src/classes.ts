import { FieldValue } from 'firebase-admin/firestore';
import { callable, db, HttpsError, requireString } from './util';

// 헷갈리는 문자(0/O, 1/I/L)는 뺀다.
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

function randomCode(len = 6): string {
  let s = '';
  for (let i = 0; i < len; i++) s += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  return s;
}

async function requireProfileWithoutClass(uid: string) {
  const user = await db().doc(`users/${uid}`).get();
  if (!user.exists) throw new HttpsError('failed-precondition', '프로필을 먼저 만들어주세요.');
  if (user.get('classId')) throw new HttpsError('failed-precondition', '이미 반에 들어가 있어요.');
}

export const createClass = callable<'createClass'>(async (data, uid) => {
  const name = requireString(data.name, '반 이름', 1, 20);
  await requireProfileWithoutClass(uid);

  // 초대코드는 inviteCodes/{code} 문서로 유일성을 보장한다.
  for (let attempt = 0; attempt < 5; attempt++) {
    const inviteCode = randomCode();
    const classRef = db().collection('classes').doc();
    try {
      await db().runTransaction(async (tx) => {
        const codeRef = db().doc(`inviteCodes/${inviteCode}`);
        if ((await tx.get(codeRef)).exists) throw new Error('code-taken');
        tx.create(codeRef, { classId: classRef.id });
        tx.create(classRef, {
          name,
          inviteCode,
          ownerUid: uid,
          memberUids: [uid],
          createdAt: FieldValue.serverTimestamp(),
        });
        tx.update(db().doc(`users/${uid}`), { classId: classRef.id });
      });
      return { classId: classRef.id, inviteCode };
    } catch (e) {
      if (e instanceof Error && e.message === 'code-taken') continue;
      throw e;
    }
  }
  throw new HttpsError('resource-exhausted', '초대코드를 만들지 못했어요. 다시 시도해주세요.');
});

export const joinClass = callable<'joinClass'>(async (data, uid) => {
  const inviteCode = requireString(data.inviteCode, '초대코드', 6, 6).toUpperCase();
  await requireProfileWithoutClass(uid);

  const code = await db().doc(`inviteCodes/${inviteCode}`).get();
  if (!code.exists) throw new HttpsError('not-found', '초대코드를 찾을 수 없어요.');
  const classId = code.get('classId') as string;

  await db().runTransaction(async (tx) => {
    tx.update(db().doc(`classes/${classId}`), { memberUids: FieldValue.arrayUnion(uid) });
    tx.update(db().doc(`users/${uid}`), { classId });
  });
  return { classId };
});
