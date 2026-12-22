import { DAILY_CAP_SEC, HEARTBEAT_MAX_CREDIT_SEC } from './progression';

export const FOCUS_CHECK_MIN_SEC = 30 * 60;
export const FOCUS_CHECK_MAX_SEC = 60 * 60;
/** 집중 체크 시각 이후 이 시간 안에 응답해야 한다 (IDE에서 알림 보고 돌아올 여유). */
export const FOCUS_CHECK_GRACE_SEC = 300;
/** 이 시간 동안 heartbeat가 없으면 버려진 세션으로 보고 닫는다. */
export const STALE_SESSION_SEC = 5 * 60;

export type SessionStatus = 'active' | 'paused' | 'done';
export type PauseReason = 'user' | 'focus_missed';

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
 * - 한 번에 최대 HEARTBEAT_MAX_CREDIT_SEC 까지만 인정 (오래 끊겼다 돌아온 시간은 버림)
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

/** 하루 타임라인 칸 크기 (초). 10분 × 144칸 = 24시간 */
export const TIMELINE_SLOT_SEC = 600;
export const TIMELINE_SLOTS = 144;

/**
 * 인정된 구간 [endMs - creditSec, endMs] 를 한국 시간 기준 10분 칸들로 나눈다.
 * 자정을 넘는 부분은 오늘 칸만 남긴다 (오늘 dailyStats 에 기록하므로).
 */
export function timelineSlots(endMs: number, creditSec: number): Record<number, number> {
  const out: Record<number, number> = {};
  if (creditSec <= 0) return out;
  const kstEnd = endMs + 9 * 3600 * 1000;
  const dayStart = Math.floor(kstEnd / 86400000) * 86400000;
  let t = Math.max(kstEnd - creditSec * 1000, dayStart);
  while (t < kstEnd) {
    const slot = Math.floor((t - dayStart) / (TIMELINE_SLOT_SEC * 1000));
    const slotEnd = dayStart + (slot + 1) * TIMELINE_SLOT_SEC * 1000;
    const until = Math.min(slotEnd, kstEnd);
    out[slot] = (out[slot] ?? 0) + Math.round((until - t) / 1000);
    t = until;
  }
  return out;
}
