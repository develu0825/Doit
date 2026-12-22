import { create } from 'zustand';
import Phaser from 'phaser';
import { DEFAULT_APPEARANCE, type Appearance } from '@doit/shared';

interface GameState {
  /** React → 씬 */
  appearance: Appearance;
  name: string;
  /** 공부 세션이 진행 중(active)이면 자리에 묶인다 */
  locked: boolean;
  /** 씬 → React */
  seatId: string | null;
  nearSeatId: string | null;
  zone: string | null;
  player: { col: number; row: number };
}

export const useGameStore = create<GameState>(() => ({
  appearance: DEFAULT_APPEARANCE,
  name: '',
  locked: false,
  seatId: null,
  nearSeatId: null,
  zone: null,
  player: { col: 0, row: 0 },
}));

/** React → 씬 일회성 명령 ('sit': 근처 자리에 앉기, 'goSeat': 가장 가까운 빈자리로 가서 앉기) */
export const gameEvents = new Phaser.Events.EventEmitter();
