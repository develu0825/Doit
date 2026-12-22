export const STATS = ['lang', 'logic', 'foreign', 'inquiry', 'focus'] as const;
export type Stat = (typeof STATS)[number];

export const SUBJECTS = {
  korean: { label: '국어', stat: 'lang', icon: '📖' },
  math: { label: '수학', stat: 'logic', icon: '📐' },
  english: { label: '영어', stat: 'foreign', icon: '🔤' },
  social: { label: '사탐', stat: 'inquiry', icon: '🌏' },
  science: { label: '과탐', stat: 'inquiry', icon: '🔬' },
  etc: { label: '기타', stat: 'focus', icon: '✏️' },
} as const satisfies Record<string, { label: string; stat: Stat; icon: string }>;

export type Subject = keyof typeof SUBJECTS;

export const STAT_LABELS: Record<Stat, string> = {
  lang: '언어력',
  logic: '논리력',
  foreign: '외국어',
  inquiry: '탐구력',
  focus: '집중력',
};

export const STAT_ICONS: Record<Stat, string> = {
  lang: '📜',
  logic: '🧮',
  foreign: '🗣️',
  inquiry: '🔭',
  focus: '🔥',
};

export const STAT_DESC: Record<Stat, string> = {
  lang: '국어를 공부하면 올라요',
  logic: '수학을 공부하면 올라요',
  foreign: '영어를 공부하면 올라요',
  inquiry: '사탐·과탐을 공부하면 올라요',
  focus: '1당 XP +1% (최대 +20%)',
};
