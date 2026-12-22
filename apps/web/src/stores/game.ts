import { create } from 'zustand';
import Phaser from 'phaser';
import { DEFAULT_APPEARANCE, type Appearance } from '@doit/shared';
import type { Facing, Pose } from '../game/avatar/model';

interface GameState {
  /** React → 씬 */
  appearance: Appearance;
  name: string;
  /** 공부 세션이 진행 중(active)이면 자리에 묶인다 */
  locked: boolean;
  /** 내 머리 위 말풍선 */
  myBubble: string | null;
  /** 씬 → React */
  seatId: string | null;
  nearSeatId: string | null;
  zone: string | null;
  player: { col: number; row: number };
  /** 실시간 전송용 정밀 위치 */
  pos: { col: number; row: number; facing: Facing; pose: Pose };
}

export const useGameStore = create<GameState>(() => ({
  appearance: DEFAULT_APPEARANCE,
  name: '',
  locked: false,
  myBubble: null,
  seatId: null,
  nearSeatId: null,
  zone: null,
  player: { col: 0, row: 0 },
  pos: { col: 0, row: 0, facing: 'pr', pose: 'stand' },
}));

/** React → 씬 일회성 명령 ('sit': 근처 자리에 앉기, 'goSeat': 가장 가까운 빈자리로 가서 앉기) */
export const gameEvents = new Phaser.Events.EventEmitter();
