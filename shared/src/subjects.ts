/** 작업 종류. 고른 종류의 스탯이 오른다. */
export const STATS = ['dev', 'study', 'design', 'plan', 'focus'] as const;
export type Stat = (typeof STATS)[number];

export const CATEGORIES = {
  dev: { label: '개발', stat: 'dev', color: 0x5aa9ff },
  study: { label: '공부', stat: 'study', color: 0x7ad38c },
  design: { label: '디자인', stat: 'design', color: 0xf28bb4 },
  plan: { label: '기획', stat: 'plan', color: 0xf5c451 },
  etc: { label: '기타', stat: 'focus', color: 0xb9a7ff },
} as const satisfies Record<string, { label: string; stat: Stat; color: number }>;

export type Category = keyof typeof CATEGORIES;

export const STAT_LABELS: Record<Stat, string> = {
  dev: '개발력',
  study: '학습력',
  design: '디자인',
  plan: '기획력',
  focus: '집중력',
};

export const STAT_DESC: Record<Stat, string> = {
  dev: '개발 작업을 하면 올라요',
  study: '공부 작업을 하면 올라요',
  design: '디자인 작업을 하면 올라요',
  plan: '기획·문서 작업을 하면 올라요',
  focus: '1당 EXP +1% (최대 +20%)',
};

export const TASK_TITLE_MAX = 30;
