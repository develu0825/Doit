import type { Category, Stat } from './subjects';
import type { Appearance } from './avatar';
import type { Slot } from './items';
import type { SessionStatus } from './session';
import type { DrinkId, LaptopId } from './desk';

import type { CafeId } from './cafes';

/** 예전에 모두가 쓰던 카페 id. 지금은 2학년 3반 카페 (cafes.ts CAFES). 호환용으로 남겨 둔다 */
export const CAFE_ID = 'cafe';

/** Cloud Functions callable 요청/응답 타입. 클라이언트와 서버가 같이 쓴다. */
export interface Api {
  /**
   * 새 프로필 만들기 또는 이름 바꾸기. 닉네임·외형은 다른 사람과 겹치면 already-exists.
   * 새 사람은 반이 없다 (광장만). 반은 어드민이 setUserClass 로 정한다
   */
  createProfile: { req: { name: string; appearance?: Appearance }; res: { ok: true } };
  /** 외형 바꾸기. 다른 사람과 6가지가 모두 같으면 already-exists */
  updateAppearance: { req: { appearance: Appearance }; res: { ok: true } };
  /** 반(카페) 고르기·바꾸기. 예전 반 멤버에서 빠지고 새 반 멤버가 된다 */
  /** 어드민만: 누구를 어느 반에 넣을지 (null 이면 반 없음 = 광장만) */
  setUserClass: { req: { uid: string; classId: CafeId | null }; res: { ok: true } };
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
