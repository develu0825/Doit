import { DAILY_CAP_SEC, HEARTBEAT_MAX_CREDIT_SEC } from './progression';

export const FOCUS_CHECK_MIN_SEC = 30 * 60;
export const FOCUS_CHECK_MAX_SEC = 60 * 60;
/** 집중 체크 시각 이후 이 시간 안에 응답해야 한다 (heartbeat 주기 + 클릭 여유). */
export const FOCUS_CHECK_GRACE_SEC = 150;
/** 이 시간 동안 heartbeat가 없으면 버려진 세션으로 보고 닫는다. */
export const STALE_SESSION_SEC = 5 * 60;

export type SessionStatus = 'active' | 'paused' | 'done';
export type PauseReason = 'user' | 'hidden' | 'focus_missed';

/** 한국 시간 기준 날짜 키 (yyyymmdd). 하루 집계와 일일 상한에 쓴다. */
export function dateKeyKST(ms: number): string {
  const d = new Date(ms + 9 * 3600 * 1000);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}${m}${day}`;
}

export function randomFocusDelaySec(rand: () => number = Math.random): number {
  return Math.round(FOCUS_CHECK_MIN_SEC + rand() * (FOCUS_CHECK_MAX_SEC - FOCUS_CHECK_MIN_SEC));
}

export interface CreditInput {
  lastBeatMs: number;
  nowMs: number;
  /** 다음 집중 체크 시각. 이미 응답했으면 다음 예정 시각이다. */
  focusCheckAtMs: number;
  dailyUsedSec: number;
}

export interface CreditResult {
  creditSec: number;
  /** 집중 체크 응답 기한을 넘겼다. 세션을 멈춰야 한다. */
  focusMissed: boolean;
}

/**
 * 마지막 heartbeat 이후 인정할 공부 시간(초)을 계산한다.
 * - 한 번에 최대 HEARTBEAT_MAX_CREDIT_SEC 까지만 인정 (끊겼다 돌아온 시간은 버림)
 * - 집중 체크를 놓쳤으면 체크 시각까지만 인정
 * - 하루 상한을 넘지 않게 자른다
 */
export function computeCredit({ lastBeatMs, nowMs, focusCheckAtMs, dailyUsedSec }: CreditInput): CreditResult {
  const focusMissed = nowMs > focusCheckAtMs + FOCUS_CHECK_GRACE_SEC * 1000;
  const endMs = focusMissed ? Math.min(nowMs, focusCheckAtMs) : nowMs;
  const raw = Math.floor((endMs - lastBeatMs) / 1000);
  const capped = Math.min(Math.max(raw, 0), HEARTBEAT_MAX_CREDIT_SEC);
  const remainingToday = Math.max(0, DAILY_CAP_SEC - dailyUsedSec);
  return { creditSec: Math.min(capped, remainingToday), focusMissed };
}

export function isFocusCheckDue(nowMs: number, focusCheckAtMs: number): boolean {
  return nowMs >= focusCheckAtMs && nowMs <= focusCheckAtMs + FOCUS_CHECK_GRACE_SEC * 1000;
}
