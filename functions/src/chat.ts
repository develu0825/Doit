import { getDatabase } from 'firebase-admin/database';
import { logger } from 'firebase-functions/v2';
import { onSchedule } from 'firebase-functions/v2/scheduler';

const KEEP_MS = 24 * 3600 * 1000;

/** 반 채팅은 하루 지난 메시지를 지운다 (DB 가 끝없이 커지지 않게) */
export const pruneChat = onSchedule({ schedule: 'every 60 minutes', timeZone: 'Asia/Seoul' }, async () => {
  const rtdb = getDatabase();
  const rooms = await rtdb.ref('rooms').get();
  const cutoff = Date.now() - KEEP_MS;
  let removed = 0;
  for (const classId of Object.keys(rooms.val() ?? {})) {
    const old = await rtdb.ref(`rooms/${classId}/chat`).orderByChild('at').endAt(cutoff).limitToFirst(500).get();
    const updates: Record<string, null> = {};
    old.forEach((m) => {
      updates[m.key!] = null;
    });
    if (Object.keys(updates).length) {
      await rtdb.ref(`rooms/${classId}/chat`).update(updates);
      removed += Object.keys(updates).length;
    }
  }
  if (removed) logger.info(`pruned ${removed} chat messages`);
});
