/**
 * 몸으로 하는 감정 표현(동작): 춤추기, 기타 치기 등. 모두에게 같은 동작이 보인다.
 * presence 의 act 필드로 동기화하고, 프레임 박자는 각자 화면에서 돌린다.
 */
export type ActId = 'dance' | 'guitar' | 'wave' | 'cheer';

export interface ActDef {
  id: ActId;
  label: string;
  /** 단축키 (1~6 은 말풍선 리액션) */
  key: string;
  /** 앉아서도 할 수 있는 동작 */
  seated: boolean;
}

export const ACTS: readonly ActDef[] = [
  { id: 'dance', label: '춤추기', key: '7', seated: false },
  { id: 'guitar', label: '기타 치기', key: '8', seated: true },
  { id: 'wave', label: '손 흔들기', key: '9', seated: true },
  { id: 'cheer', label: '만세', key: '0', seated: false },
];

/** 동작이 이어지는 최대 시간 (그 뒤엔 그냥 선다) */
export const ACT_MS = 8000;

export interface ActState {
  a: ActId;
  /** 시작 시각 (보낸 사람 시계, ms) */
  at: number;
}

export const isActId = (v: unknown): v is ActId => ACTS.some((d) => d.id === v);

/** 아직 재생 중인 동작이면 그 id, 아니면 null (모르는 동작·시간 지난 동작은 무시) */
export function liveAct(act: ActState | null | undefined, now: number): ActId | null {
  if (!act || !isActId(act.a) || typeof act.at !== 'number') return null;
  const age = now - act.at;
  // 시계가 조금 어긋나 미래 시각이어도 봐준다
  return age >= -2000 && age < ACT_MS ? act.a : null;
}

/** 지금 자세에서 이 동작을 할 수 있나 (서 있으면 모두, 앉아 있으면 앉아서 되는 것만) */
export function actFits(a: ActId, posture: 'stand' | 'sit' | 'other'): boolean {
  if (posture === 'stand') return true;
  if (posture === 'sit') return ACTS.find((d) => d.id === a)!.seated;
  return false;
}
