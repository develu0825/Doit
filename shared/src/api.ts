import type { Category, Stat } from './subjects';
import type { Appearance } from './avatar';
import type { Slot } from './items';
import type { SessionStatus } from './session';

/** Cloud Functions callable 요청/응답 타입. 클라이언트와 서버가 같이 쓴다. */
export interface Api {
  createProfile: { req: { name: string; appearance?: Appearance }; res: { ok: true } };
  createClass: { req: { name: string }; res: { classId: string; inviteCode: string } };
  joinClass: { req: { inviteCode: string }; res: { classId: string } };
  startSession: { req: { category: Category; title: string }; res: { sessionId: string } };
  heartbeat: { req: { sessionId: string }; res: HeartbeatRes };
  pauseSession: { req: { sessionId: string }; res: HeartbeatRes };
  resumeSession: { req: { sessionId: string }; res: { ok: true } };
  confirmFocus: { req: { sessionId: string }; res: { ok: true } };
  endSession: { req: { sessionId: string }; res: SessionSummary };
  allocateStat: { req: { stat: Stat; points: number }; res: { ok: true } };
  buyItem: { req: { itemId: string }; res: { ok: true } };
  equipItem: { req: { slot: Slot; itemId: string | null }; res: { ok: true } };
}

export interface HeartbeatRes {
  status: SessionStatus;
  validSec: number;
  todaySec: number;
  focusCheckDue: boolean;
}

export type ApiName = keyof Api;

export interface SessionSummary {
  validSec: number;
  xpGained: number;
  coinsGained: number;
  levelUps: number;
}
