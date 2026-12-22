import type { Timestamp } from 'firebase/firestore';
import type { Appearance, Category, Desk, Equipped, SessionStatus, Stat, PauseReason } from '@doit/shared';

export interface UserDoc {
  name: string;
  classId: string | null;
  activeSessionId: string | null;
  level: number;
  xp: number;
  coins: number;
  freePoints: number;
  /** 연속 작업 기록 (서버가 씀) */
  run?: { sec: number; lastAtMs: number };
  stats: Record<Stat, number>;
  statXp: Record<Stat, number>;
  streak: number;
  lastStudyDate: string | null;
  appearance?: Appearance;
  inventory?: string[];
  equipped?: Equipped;
  /** 앉을 때 책상에 놓이는 노트북·음료 (서버 setDesk 로만 씀) */
  desk?: Desk;
}

export interface ClassDoc {
  name: string;
  inviteCode: string;
  ownerUid: string;
  memberUids: string[];
}

export interface SessionDoc {
  uid: string;
  classId: string;
  category: Category;
  title: string;
  status: SessionStatus;
  pauseReason?: PauseReason;
  startedAt: Timestamp;
  lastBeat: Timestamp;
  validSec: number;
  xpGained?: number;
  coinsGained?: number;
  levelUps?: number;
}

export interface DailyStatsDoc {
  uid: string;
  classId: string;
  date: string;
  totalSec: number;
  byCategory: Partial<Record<Category, number>>;
}
