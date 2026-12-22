import { useEffect } from 'react';
import { onChildAdded, onChildChanged, onChildRemoved, onDisconnect, onValue, ref, remove, set, update, type DatabaseReference } from 'firebase/database';
import { signOut } from 'firebase/auth';
import { normalizeAppearance } from '@doit/shared';
import { auth, rtdb } from '../firebase/client';
import { call } from '../firebase/api';
import { useAuthStore } from '../stores/auth';
import { useGameStore } from '../stores/game';
import { useRoomStore } from '../stores/room';
import { useStudyStore } from '../stores/study';
import { bubbleFor, type PresenceState } from '../multiplayer/presence';

/** 보내는 최소 간격. 움직이면 바로 보내고, 그다음은 이 간격을 지킨다 */
const SEND_MS = 100;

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
    myPresence = me;
    // 마지막으로 보낸 값 (필드별 JSON). 바뀐 필드만 보낸다
    let sent: Record<string, string> | null = null;
    let sentAt = 0;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let prevPos: { col: number; row: number; t: number } | null = null;
    let prevV = { vc: 0, vr: 0 };

    const snapshot = (): PresenceState => {
      const g = useGameStore.getState();
      const sess = useStudyStore.getState().session;
      // 속도: 직전 기록 위치와 비교 (멈추면 0)
      const t = performance.now();
      let vc = 0;
      let vr = 0;
      if (prevPos && t - prevPos.t > 0 && t - prevPos.t < 1000 && g.pos.pose === 'walk') {
        vc = ((g.pos.col - prevPos.col) / (t - prevPos.t)) * 1000;
        vr = ((g.pos.row - prevPos.row) / (t - prevPos.t)) * 1000;
        // 순간이동(층 이동·자리 비움)은 속도가 아니다
        if (Math.hypot(vc, vr) > 6) vc = vr = 0;
        // 기록 간격이 들쭉날쭉해서 생기는 흔들림을 직전 값과 평균 내 줄인다
        vc = Math.round(((vc + prevV.vc) / 2) * 100) / 100;
        vr = Math.round(((vr + prevV.vr) / 2) * 100) / 100;
      }
      prevPos = { col: g.pos.col, row: g.pos.row, t };
      prevV = { vc, vr };
      return {
        vc,
        vr,
        name: g.name,
        appearance: g.appearance,
        equipped: g.equipped,
        col: Math.round(g.pos.col * 100) / 100,
        row: Math.round(g.pos.row * 100) / 100,
        facing: g.pos.facing,
        angle: Math.round(g.pos.angle * 1000) / 1000,
        pose: g.pos.pose,
        seatId: g.seatId,
        floor: g.floor,
        state: !sess ? 'idle' : sess.status === 'active' ? 'studying' : 'break',
        category: sess?.category ?? null,
        title: sess?.title ?? null,
        studySec: sess?.validSec ?? 0,
        studyAt: sess?.lastBeat.toMillis() ?? 0,
        emote: emoteRef.current,
      };
    };
    const flush = () => {
      timer = null;
      const s = snapshot();
      const now: Record<string, string> = {};
      for (const [k, v] of Object.entries(s)) now[k] = JSON.stringify(v ?? null);
      sentAt = Date.now();
      if (!sent) {
        sent = now;
        set(me, s).catch(() => {});
        return;
      }
      // 바뀐 필드만 (위치만 바뀌면 몇십 바이트)
      const changed: Record<string, unknown> = {};
      for (const k of Object.keys(now)) if (now[k] !== sent[k]) changed[k] = (s as unknown as Record<string, unknown>)[k] ?? null;
      if (!Object.keys(changed).length) return;
      sent = now;
      update(me, changed).catch(() => {});
    };
    const schedule = () => {
      if (timer) return;
      timer = setTimeout(flush, Math.max(0, SEND_MS - (Date.now() - sentAt)));
    };

    // 재접속할 때마다 onDisconnect 를 다시 건다
    const offConn = onValue(ref(rtdb, '.info/connected'), (snap) => {
      if (snap.val() !== true) return;
      onDisconnect(me)
        .remove()
        .then(() => {
          sent = null;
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
      if (myPresence === me) myPresence = null;
      remove(me).catch(() => {});
    };
  }, [classId, uid]);

  emoteRef.current = emote;
  useEffect(() => {
    emitEmote?.();
  }, [emote]);
}

const emoteRef: { current: PresenceState['emote'] } = { current: null };
let myPresence: DatabaseReference | null = null;

/**
 * 로그아웃: 로그인 상태일 때 먼저 내 자리 표시를 지우고, 진행 중인 작업은 정상 종료한다.
 * (signOut 뒤에는 권한이 없어서 지울 수 없어 유령 캐릭터가 남는다)
 */
export async function leaveAndSignOut() {
  const sess = useStudyStore.getState().session;
  if (sess && sess.status !== 'done') await call('endSession', { sessionId: sess.id }).catch(() => {});
  if (myPresence) await remove(myPresence).catch(() => {});
  myPresence = null;
  await signOut(auth);
}
let emitEmote: (() => void) | null = null;

/** 내 말풍선 문구를 1초마다 계산해서 게임 스토어에 넣는다 */
export function useMyBubble(emote: PresenceState['emote']) {
  useEffect(() => {
    const tick = () => {
      const sess = useStudyStore.getState().session;
      const g = useGameStore.getState();
      // 내 작업 시간은 화면 아래 타이머에 보이니, 내 머리 위에는 리액션·잠만 띄운다
      const text = bubbleFor(
        {
          pose: g.seatId && g.floor === 2 ? 'sleep' : undefined,
          state: 'idle',
          category: null,
          title: null,
          studySec: 0,
          studyAt: 0,
          emote,
        },
        Date.now(),
      );
      const prev = useGameStore.getState().myBubble;
      if (prev?.text !== text?.text || prev?.detail !== text?.detail) useGameStore.setState({ myBubble: text });
    };
    tick();
    const t = setInterval(tick, 1000);
    const off = useGameStore.subscribe((s, prev) => {
      if (s.seatId !== prev.seatId || s.floor !== prev.floor) tick();
    });
    return () => {
      clearInterval(t);
      off();
    };
  }, [emote]);
}
