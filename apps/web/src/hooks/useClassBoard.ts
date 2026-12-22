import { useEffect, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { dateKeyKST } from '@doit/shared';
import { db } from '../firebase/client';
import type { DailyStatsDoc, UserDoc } from '../firebase/types';

export interface BoardRow {
  uid: string;
  name: string;
  studying: boolean;
  todaySec: number;
}

/** 반 친구 목록 + 오늘 공부 시간. */
export function useClassBoard(classId: string | null): BoardRow[] {
  const [members, setMembers] = useState<Record<string, UserDoc>>({});
  const [daily, setDaily] = useState<Record<string, number>>({});
  const today = dateKeyKST(Date.now());

  useEffect(() => {
    if (!classId) return;
    return onSnapshot(query(collection(db, 'users'), where('classId', '==', classId)), (snap) => {
      setMembers(Object.fromEntries(snap.docs.map((d) => [d.id, d.data() as UserDoc])));
    });
  }, [classId]);

  useEffect(() => {
    if (!classId) return;
    const q = query(collection(db, 'dailyStats'), where('classId', '==', classId), where('date', '==', today));
    return onSnapshot(q, (snap) => {
      setDaily(Object.fromEntries(snap.docs.map((d) => [(d.data() as DailyStatsDoc).uid, (d.data() as DailyStatsDoc).totalSec])));
    });
  }, [classId, today]);

  return Object.entries(members)
    .map(([uid, u]) => ({ uid, name: u.name, studying: !!u.activeSessionId, todaySec: daily[uid] ?? 0 }))
    .sort((a, b) => b.todaySec - a.todaySec);
}
