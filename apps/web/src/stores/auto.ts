import { create } from 'zustand';

/** 확장 프로그램이 알려주는, 지금 보고 있는 크롬 탭의 종류 (주소는 받지 않는다) */
export type ExtCategory = 'work' | 'play' | 'other' | 'doit' | 'outside';
/** 데스크톱 도우미가 알려주는, 맨 앞에 있는 앱의 종류 (앱 이름은 받지 않는다) */
export type DeskCategory = 'work' | 'play' | 'other' | 'browser';

interface AutoState {
  /** 컴퓨터 자리 비움 감지 (Idle Detection) 권한 */
  idlePerm: 'unsupported' | 'prompt' | 'granted' | 'denied';
  /** 키보드·마우스를 5분 넘게 안 만졌거나 화면이 잠김 */
  idle: boolean;
  /** 확장 프로그램이 설치돼 있으면 마지막으로 받은 탭 종류 */
  ext: ExtCategory | null;
  /** 데스크톱 도우미가 켜져 있으면 지금 앱 종류 */
  desk: DeskCategory | null;
}

export const useAutoStore = create<AutoState>(() => ({ idlePerm: 'unsupported', idle: false, ext: null, desk: null }));

if (import.meta.env.DEV) Object.assign(window, { __doitAuto: useAutoStore });
