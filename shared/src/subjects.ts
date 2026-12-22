export const STATS = ['lang', 'logic', 'foreign', 'inquiry', 'focus'] as const;
export type Stat = (typeof STATS)[number];

export const SUBJECTS = {
  korean: { label: '국어', stat: 'lang' },
  math: { label: '수학', stat: 'logic' },
  english: { label: '영어', stat: 'foreign' },
  social: { label: '사탐', stat: 'inquiry' },
  science: { label: '과탐', stat: 'inquiry' },
  etc: { label: '기타', stat: 'focus' },
} as const satisfies Record<string, { label: string; stat: Stat }>;

export type Subject = keyof typeof SUBJECTS;

export const STAT_LABELS: Record<Stat, string> = {
  lang: '언어력',
  logic: '논리력',
  foreign: '외국어',
  inquiry: '탐구력',
  focus: '집중력',
};
