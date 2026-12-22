import { create } from 'zustand';
import Phaser from 'phaser';
import { DEFAULT_APPEARANCE, type Appearance, type Equipped } from '@doit/shared';
import type { Facing, Pose } from '../game/avatar/model';
import type { Bubble } from '../multiplayer/presence';

interface GameState {
  /** React → 씬 */
  appearance: Appearance;
  equipped: Equipped;
  name: string;
  /** 로그인 전 배경으로만 보여줄 때: 내 캐릭터를 숨긴다 */
  spectator: boolean;
  /** 공부 세션이 진행 중(active)이면 자리에 묶인다 */
  locked: boolean;
  /** 내 머리 위 말풍선 */
  myBubble: Bubble | null;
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
  equipped: {},
  name: '',
  spectator: false,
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
