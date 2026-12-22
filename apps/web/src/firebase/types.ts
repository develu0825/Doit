import type { Timestamp } from 'firebase/firestore';
import type { SessionStatus, Stat, Subject, PauseReason } from '@doit/shared';

export interface UserDoc {
  name: string;
  classId: string | null;
  activeSessionId: string | null;
  level: number;
  xp: number;
  coins: number;
  freePoints: number;
  stats: Record<Stat, number>;
  statXp: Record<Stat, number>;
  streak: number;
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
  subject: Subject;
  status: SessionStatus;
  pauseReason?: PauseReason;
  startedAt: Timestamp;
  lastBeat: Timestamp;
  validSec: number;
}

export interface DailyStatsDoc {
  uid: string;
  classId: string;
  date: string;
  totalSec: number;
  bySubject: Partial<Record<Subject, number>>;
}
