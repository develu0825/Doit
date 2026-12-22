import { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { dateKeyKST } from '@doit/shared';
import { db } from '../firebase/client';
import type { DailyStatsDoc } from '../firebase/types';
import { useAuthStore } from '../stores/auth';

/** 오늘 내 기록 (총 작업 시간 + 10분 칸 타임라인) */
export function useMyToday() {
  const uid = useAuthStore((s) => s.uid);
  const [today, setToday] = useState(() => dateKeyKST(Date.now()));
  const [data, setData] = useState<{ totalSec: number; timeline: Record<string, number>; byCategory: Record<string, number> }>({ totalSec: 0, timeline: {}, byCategory: {} });

  // 자정이 지나면 새 날짜로
  useEffect(() => {
    const t = setInterval(() => setToday(dateKeyKST(Date.now())), 30_000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (!uid) return;
    return onSnapshot(doc(db, 'dailyStats', `${uid}_${today}`), (snap) => {
      const d = snap.data() as (DailyStatsDoc & { timeline?: Record<string, number> }) | undefined;
      setData({ totalSec: d?.totalSec ?? 0, timeline: d?.timeline ?? {}, byCategory: (d?.byCategory as Record<string, number>) ?? {} });
    });
  }, [uid, today]);

  return data;
}
