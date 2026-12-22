import { SUBJECTS, type Appearance, type Subject } from '@doit/shared';
import type { Facing, Pose } from '../game/avatar/model';

/** rooms/{classId}/presence/{uid} 에 올라가는 실시간 상태 */
export interface PresenceState {
  name: string;
  appearance: Appearance;
  col: number;
  row: number;
  facing: Facing;
  pose: Pose;
  seatId: string | null;
  state: 'idle' | 'studying' | 'break';
  subject: Subject | null;
  /** studyAt 시점의 인정된 공부 시간(초). 표시용 */
  studySec: number;
  studyAt: number;
  emote: { e: string; at: number } | null;
}

export const EMOTES = ['👋', '😀', '🔥', '💤', '👍', '😭'] as const;
export const EMOTE_MS = 3500;

function clock(sec: number) {
  const s = Math.floor(sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

/** 머리 위 말풍선 문구 */
export function bubbleFor(p: Pick<PresenceState, 'state' | 'subject' | 'studySec' | 'studyAt' | 'emote'>, now: number): string | null {
  if (p.emote && now - p.emote.at < EMOTE_MS) return p.emote.e;
  if (p.state === 'studying' && p.subject) {
    // 서버와 같은 90초 상한 안에서만 흘러가게 보인다
    const live = p.studySec + Math.min(90, Math.max(0, (now - p.studyAt) / 1000));
    return `${SUBJECTS[p.subject].icon} ${SUBJECTS[p.subject].label} ${clock(live)}`;
  }
  if (p.state === 'break') return '☕ 쉬는 중';
  return null;
}
