import { FieldValue } from 'firebase-admin/firestore';
import { STATS } from '@doit/shared';
import { callable, db, requireString } from './util';

export const createProfile = callable<'createProfile'>(async (data, uid) => {
  const name = requireString(data.name, '이름', 1, 12);
  const ref = db().doc(`users/${uid}`);
  await db().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (snap.exists) {
      tx.update(ref, { name });
      return;
    }
    const zeros = Object.fromEntries(STATS.map((s) => [s, 0]));
    tx.set(ref, {
      name,
      classId: null,
      activeSessionId: null,
      level: 1,
      xp: 0,
      coins: 0,
      freePoints: 0,
      stats: zeros,
      statXp: zeros,
      streak: 0,
      lastStudyDate: null,
      createdAt: FieldValue.serverTimestamp(),
    });
  });
  return { ok: true };
});
