/** 레벨 lv → lv+1 에 필요한 XP. 1분 공부 = 1 XP 기준. */
export function xpToNext(lv: number): number {
  return Math.round(60 * Math.pow(lv, 1.5));
}

/** 누적 XP로부터 현재 레벨과 레벨 내 진행도를 계산한다. */
export function levelFromXp(totalXp: number): { level: number; xpInLevel: number; xpNeeded: number } {
  let level = 1;
  let remaining = Math.max(0, Math.floor(totalXp));
  while (remaining >= xpToNext(level)) {
    remaining -= xpToNext(level);
    level++;
  }
  return { level, xpInLevel: remaining, xpNeeded: xpToNext(level) };
}

export const HEARTBEAT_INTERVAL_SEC = 60;
export const HEARTBEAT_MAX_CREDIT_SEC = 90;
export const DAILY_CAP_SEC = 14 * 3600;
export const GROUP_BONUS_MIN_PEOPLE = 3;
export const GROUP_BONUS_MULTIPLIER = 1.2;
export const ITEM_BUFF_CAP = 0.2;
