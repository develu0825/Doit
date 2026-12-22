import { useEffect } from 'react';
import { create } from 'zustand';
import { limitToLast, onChildAdded, push, query, ref, serverTimestamp } from 'firebase/database';
import { rtdb } from '../firebase/client';
import { CHAT_MAX } from '../multiplayer/presence';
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

/** 같은 반 채팅 (최근 40개만 받는다) */
export const useChatStore = create<{ msgs: ChatMsg[] }>(() => ({ msgs: [] }));

export function useChat() {
  const uid = useAuthStore((s) => s.uid);
  const classId = useAuthStore((s) => s.profile?.classId ?? null);
  useEffect(() => {
    if (!classId || !uid) return;
    const off = onChildAdded(query(ref(rtdb, `rooms/${classId}/chat`), limitToLast(KEEP)), (snap) => {
      const v = snap.val() as Omit<ChatMsg, 'id'> | null;
      if (!v || typeof v.text !== 'string') return;
      useChatStore.setState((s) => ({ msgs: [...s.msgs, { ...v, id: snap.key! }].slice(-KEEP) }));
    });
    return () => {
      off();
      useChatStore.setState({ msgs: [] });
    };
  }, [classId, uid]);
}

let lastSent = 0;

/** 보내기: 기록에 남기고, 머리 위 말풍선으로도 띄운다. 너무 빨리 연달아 보내면 무시한다 */
export async function sendChat(text: string, showBubble: (t: string) => void) {
  const t = text.replace(/\s+/g, ' ').trim().slice(0, CHAT_MAX);
  const { uid, profile } = useAuthStore.getState();
  if (!t || !uid || !profile?.classId || Date.now() - lastSent < 800) return false;
  lastSent = Date.now();
  showBubble(t);
  await push(ref(rtdb, `rooms/${profile.classId}/chat`), {
    uid,
    name: (useGameStore.getState().name || profile.name).slice(0, 12),
    text: t,
    at: serverTimestamp(),
  }).catch(() => {});
  return true;
}
