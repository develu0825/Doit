import { useEffect } from 'react';
import { onChildAdded, onChildChanged, onChildRemoved, onDisconnect, onValue, ref, remove, set } from 'firebase/database';
import { normalizeAppearance } from '@doit/shared';
import { rtdb } from '../firebase/client';
import { useAuthStore } from '../stores/auth';
import { useGameStore } from '../stores/game';
import { useRoomStore } from '../stores/room';
import { useStudyStore } from '../stores/study';
import { bubbleFor, type PresenceState } from '../multiplayer/presence';

const SEND_MS = 200;

/** 내 상태를 rooms/{classId}/presence/{uid} 로 올리고, 친구들 상태를 받는다 */
export function usePresence(emote: PresenceState['emote']) {
  const uid = useAuthStore((s) => s.uid);
  const classId = useAuthStore((s) => s.profile?.classId ?? null);

  // 받기
  useEffect(() => {
    if (!classId || !uid) return;
    const room = ref(rtdb, `rooms/${classId}/presence`);
    const put = (key: string | null, val: PresenceState | null) => {
      if (!key || key === uid) return;
      useRoomStore.setState((s) => {
        const others = { ...s.others };
        if (val) others[key] = { ...val, appearance: normalizeAppearance(val.appearance) };
        else delete others[key];
        return { others };
      });
    };
    const offs = [
      onChildAdded(room, (snap) => put(snap.key, snap.val())),
      onChildChanged(room, (snap) => put(snap.key, snap.val())),
      onChildRemoved(room, (snap) => put(snap.key, null)),
    ];
    return () => {
      offs.forEach((o) => o());
      useRoomStore.setState({ others: {} });
    };
  }, [classId, uid]);

  // 보내기
  useEffect(() => {
    if (!classId || !uid) return;
    const me = ref(rtdb, `rooms/${classId}/presence/${uid}`);
    let last = '';
    let timer: ReturnType<typeof setTimeout> | null = null;

    const snapshot = (): PresenceState => {
      const g = useGameStore.getState();
      const sess = useStudyStore.getState().session;
      return {
        name: g.name,
        appearance: g.appearance,
        col: Math.round(g.pos.col * 100) / 100,
        row: Math.round(g.pos.row * 100) / 100,
        facing: g.pos.facing,
        pose: g.pos.pose,
        seatId: g.seatId,
        state: !sess ? 'idle' : sess.status === 'active' ? 'studying' : 'break',
        subject: sess?.subject ?? null,
        studySec: sess?.validSec ?? 0,
        studyAt: sess?.lastBeat.toMillis() ?? 0,
        emote: emoteRef.current,
      };
    };
    const flush = () => {
      timer = null;
      const s = snapshot();
      const json = JSON.stringify(s);
      if (json === last) return;
      last = json;
      set(me, s).catch(() => {});
    };
    const schedule = () => {
      if (!timer) timer = setTimeout(flush, SEND_MS);
    };

    // 재접속할 때마다 onDisconnect 를 다시 건다
    const offConn = onValue(ref(rtdb, '.info/connected'), (snap) => {
      if (snap.val() !== true) return;
      onDisconnect(me)
        .remove()
        .then(() => {
          last = '';
          flush();
        });
    });
    const offGame = useGameStore.subscribe(schedule);
    const offStudy = useStudyStore.subscribe(schedule);
    emitEmote = schedule;
    flush();

    return () => {
      offConn();
      offGame();
      offStudy();
      if (timer) clearTimeout(timer);
      emitEmote = null;
      remove(me).catch(() => {});
    };
  }, [classId, uid]);

  emoteRef.current = emote;
  useEffect(() => {
    emitEmote?.();
  }, [emote]);
}

const emoteRef: { current: PresenceState['emote'] } = { current: null };
let emitEmote: (() => void) | null = null;

/** 내 말풍선 문구를 1초마다 계산해서 게임 스토어에 넣는다 */
export function useMyBubble(emote: PresenceState['emote']) {
  useEffect(() => {
    const tick = () => {
      const sess = useStudyStore.getState().session;
      const text = bubbleFor(
        {
          state: !sess ? 'idle' : sess.status === 'active' ? 'studying' : 'break',
          subject: sess?.subject ?? null,
          studySec: sess?.validSec ?? 0,
          studyAt: sess?.lastBeat.toMillis() ?? 0,
          emote,
        },
        Date.now(),
      );
      if (useGameStore.getState().myBubble !== text) useGameStore.setState({ myBubble: text });
    };
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [emote]);
}
