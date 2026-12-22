import { create } from 'zustand';
import type { PresenceState } from '../multiplayer/presence';

/** 같은 반 다른 친구들의 실시간 상태 (나 제외) */
export const useRoomStore = create<{ others: Record<string, PresenceState> }>(() => ({ others: {} }));
