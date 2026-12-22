import { FieldValue } from 'firebase-admin/firestore';
import { CAFE_ID, STATS, normalizeAppearance, randomAppearance } from '@doit/shared';
import { callable, db, HttpsError, requireString } from './util';

export const createProfile = callable<'createProfile'>(async (data, uid) => {
  const name = requireString(data.name, '이름', 1, 12);
  const appearance = data.appearance ? normalizeAppearance(data.appearance) : null;
  const ref = db().doc(`users/${uid}`);
  await db().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (snap.exists) {
      tx.update(ref, appearance ? { name, appearance } : { name });
      return;
    }
    const zeros = Object.fromEntries(STATS.map((s) => [s, 0]));
    tx.set(ref, {
      name,
      classId: CAFE_ID,
      activeSessionId: null,
      level: 1,
      xp: 0,
      coins: 0,
      freePoints: 0,
      stats: zeros,
      statXp: zeros,
      streak: 0,
      lastStudyDate: null,
      appearance: appearance ?? randomAppearance(),
      inventory: [],
      equipped: {},
      createdAt: FieldValue.serverTimestamp(),
    });
    // 만들자마자 카페 멤버로
    tx.set(db().doc(`classes/${CAFE_ID}`), { name: 'Doit 카페', memberUids: FieldValue.arrayUnion(uid) }, { merge: true });
  });
  return { ok: true };
});

export const allocateStat = callable<'allocateStat'>(async (data, uid) => {
  if (!STATS.includes(data.stat)) throw new HttpsError('invalid-argument', '스탯이 올바르지 않아요.');
  const points = Math.floor(data.points);
  if (!(points >= 1 && points <= 100)) throw new HttpsError('invalid-argument', '포인트 수가 올바르지 않아요.');
  const ref = db().doc(`users/${uid}`);
  await db().runTransaction(async (tx) => {
    const free = ((await tx.get(ref)).get('freePoints') as number | undefined) ?? 0;
    if (free < points) throw new HttpsError('failed-precondition', '남은 포인트가 부족해요.');
    tx.update(ref, { freePoints: free - points, [`stats.${data.stat}`]: FieldValue.increment(points) });
  });
  return { ok: true };
});
