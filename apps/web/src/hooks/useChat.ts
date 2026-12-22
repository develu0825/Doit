import { useEffect } from 'react';
import { create } from 'zustand';
import { limitToLast, onChildAdded, push, query, ref, serverTimestamp } from 'firebase/database';
import { rtdb } from '../firebase/client';
import { PLAZA_ROOM } from '@doit/shared';
import { CHAT_MAX } from '../multiplayer/presence';
import { useRoomId } from './usePresence';
import { useAuthStore } from '../stores/auth';
import { useGameStore } from '../stores/game';

export interface ChatMsg {
  id: string;
  uid: string;
  name: string;
  text: string;
  at: number;
}

const KEEP = 40;

/** 지금 있는 방 채팅 (우리 반 카페 또는 광장, 최근 40개만 받는다) */
export const useChatStore = create<{ msgs: ChatMsg[] }>(() => ({ msgs: [] }));

export function useChat() {
  const uid = useAuthStore((s) => s.uid);
  const roomId = useRoomId();
  useEffect(() => {
    if (!roomId || !uid) return;
    // 방을 옮기면 예전 방 채팅은 지우고 새 방 것을 받는다
    useChatStore.setState({ msgs: [] });
    const off = onChildAdded(query(ref(rtdb, `rooms/${roomId}/chat`), limitToLast(KEEP)), (snap) => {
      const v = snap.val() as Omit<ChatMsg, 'id'> | null;
      if (!v || typeof v.text !== 'string') return;
      useChatStore.setState((s) => ({ msgs: [...s.msgs, { ...v, id: snap.key! }].slice(-KEEP) }));
    });
    return () => {
      off();
      useChatStore.setState({ msgs: [] });
    };
  }, [roomId, uid]);
}

let lastSent = 0;

/** 보내기: 기록에 남기고, 머리 위 말풍선으로도 띄운다. 너무 빨리 연달아 보내면 무시한다 */
export async function sendChat(text: string, showBubble: (t: string) => void) {
  const t = text.replace(/\s+/g, ' ').trim().slice(0, CHAT_MAX);
  const { uid, profile } = useAuthStore.getState();
  if (!t || !uid || !profile?.classId || Date.now() - lastSent < 800) return false;
  lastSent = Date.now();
  showBubble(t);
  // 광장에 있으면 모든 반이 같이 보는 광장 채팅으로
  const room = useGameStore.getState().floor === 0 ? PLAZA_ROOM : profile.classId;
  await push(ref(rtdb, `rooms/${room}/chat`), {
    uid,
    name: (useGameStore.getState().name || profile.name).slice(0, 12),
    text: t,
    at: serverTimestamp(),
  }).catch(() => {});
  return true;
}
