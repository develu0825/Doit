import { create } from 'zustand';
import { CATEGORIES, TASK_TITLE_MAX, type Category } from '@doit/shared';

/** 지금 하는 작업 (종류·이름). 앉아서 작업을 시작할 때 이걸로 시작하고, 이 기기에 기억한다 */
export interface Task {
  category: Category;
  title: string;
}

const KEY = 'doit:task';
export const DEFAULT_TASK: Task = { category: 'dev', title: '작업' };

function load(): Task {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Task> | null;
    const title = typeof v?.title === 'string' ? v.title.trim().slice(0, TASK_TITLE_MAX) : '';
    if (v && v.category && v.category in CATEGORIES && title) return { category: v.category, title };
  } catch {
    /* 기억한 게 없으면 기본값 */
  }
  return DEFAULT_TASK;
}

export const useTaskStore = create<Task>(load);

export function saveTask(t: Task) {
  useTaskStore.setState(t);
  try {
    localStorage.setItem(KEY, JSON.stringify(t));
  } catch {
    /* 저장 못 해도 이번 접속 동안은 쓴다 */
  }
}
