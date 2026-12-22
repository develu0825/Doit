import type { Category, Stat } from './subjects';
import type { Appearance } from './avatar';
import type { Slot } from './items';
import type { SessionStatus } from './session';
import type { DrinkId, LaptopId } from './desk';

/** 모두가 들어오는 카페 하나 (반을 나누지 않는다). Firestore classes/{CAFE_ID}, RTDB rooms/{CAFE_ID} */
export const CAFE_ID = 'cafe';

/** Cloud Functions callable 요청/응답 타입. 클라이언트와 서버가 같이 쓴다. */
export interface Api {
  /** 새 프로필 만들기 또는 이름 바꾸기. 닉네임·외형은 다른 사람과 겹치면 already-exists */
  createProfile: { req: { name: string; appearance?: Appearance }; res: { ok: true } };
  /** 외형 바꾸기. 다른 사람과 6가지가 모두 같으면 already-exists */
  updateAppearance: { req: { appearance: Appearance }; res: { ok: true } };
  /** 예전에 다른 반에 있던 계정을 카페로 옮긴다 */
  enterCafe: { req: Record<string, never>; res: { classId: string } };
  startSession: { req: { category: Category; title: string }; res: { sessionId: string } };
  heartbeat: { req: { sessionId: string }; res: HeartbeatRes };
  pauseSession: { req: { sessionId: string }; res: HeartbeatRes };
  resumeSession: { req: { sessionId: string }; res: { ok: true } };
  confirmFocus: { req: { sessionId: string }; res: { ok: true } };
  endSession: { req: { sessionId: string }; res: SessionSummary };
  allocateStat: { req: { stat: Stat; points: number }; res: { ok: true } };
  buyItem: { req: { itemId: string }; res: { ok: true } };
  equipItem: { req: { slot: Slot; itemId: string | null }; res: { ok: true } };
  /** 앉을 때 책상에 놓이는 노트북·음료 고르기 */
  setDesk: { req: { laptop: LaptopId; drink: DrinkId }; res: { ok: true } };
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
