import { useEffect } from 'react';
import { onChildAdded, onChildChanged, onChildRemoved, onDisconnect, onValue, ref, remove, serverTimestamp, set, update, type DatabaseReference } from 'firebase/database';
import { signOut } from 'firebase/auth';
import { normalizeAppearance } from '@doit/shared';
import { auth, rtdb, useEmulators } from '../firebase/client';
import { buildLounge } from '../game/world/cafe';
import { FACING_ANGLE } from '../game/avatar/model';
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

    const snapshot = (): PresenceState => {
      const g = useGameStore.getState();
      const sess = useStudyStore.getState().session;
      return {
        t: Date.now(),
        name: g.name,
        appearance: g.appearance,
        equipped: g.equipped,
        desk: g.desk,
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
        act: g.act,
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
      // 바뀐 필드만 (위치만 바뀌면 몇십 바이트). 시각(t)은 다른 게 바뀌었을 때만 같이 보낸다
      const changed: Record<string, unknown> = {};
      for (const k of Object.keys(now)) if (k !== 't' && now[k] !== sent[k]) changed[k] = (s as unknown as Record<string, unknown>)[k] ?? null;
      if (!Object.keys(changed).length) return;
      changed.t = s.t;
      sent = now;
      update(me, changed).catch(() => {});
    };
    const schedule = () => {
      if (timer) return;
      timer = setTimeout(flush, Math.max(0, SEND_MS - (Date.now() - sentAt)));
    };

    // 재접속할 때마다 onDisconnect 를 다시 건다: 탭을 닫으면 사라지는 대신 2층 빈자리에서 잔다
    const offConn = onValue(ref(rtdb, '.info/connected'), (snap) => {
      if (snap.val() !== true) return;
      onDisconnect(me)
        .update(sleepSpot())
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

/** 연결이 끊기면 남길 모습: 2층 빈자리(소파·빈백·책상)에서 잠 */
function sleepSpot() {
  const lounge = buildLounge();
  const taken = new Set(
    Object.values(useRoomStore.getState().others)
      .filter((o) => (o.floor ?? 1) === 2)
      .map((o) => `${Math.floor(o.col)},${Math.floor(o.row)}`),
  );
  const free = lounge.seats.filter((s) => !taken.has(`${s.col},${s.row}`));
  const s = free[Math.floor(Math.random() * free.length)] ?? lounge.seats[0]!;
  return {
    floor: 2,
    col: s.col + 0.5,
    row: s.row + 0.5,
    facing: s.facing,
    angle: FACING_ANGLE[s.facing],
    pose: s.rest ?? 'sleep',
    seatId: s.id,
    state: 'idle',
    category: null,
    title: null,
    emote: null,
    act: null,
    offlineAt: serverTimestamp(),
  };
}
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
      // 친구들 머리 위와 똑같이 내 작업 시간도 보여 준다
      const text = bubbleFor(
        {
          pose: g.seatId && g.floor === 2 ? 'sleep' : undefined,
          state: !sess ? 'idle' : sess.status === 'active' ? 'studying' : 'break',
          category: sess?.category ?? null,
          title: sess?.title ?? null,
          studySec: sess?.validSec ?? 0,
          studyAt: sess?.lastBeat.toMillis() ?? 0,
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
    // 작업을 시작·멈추면 1초 기다리지 않고 바로 바꾼다
    const offStudy = useStudyStore.subscribe((s, prev) => s.session?.status !== prev.session?.status && tick());
    return () => {
      clearInterval(t);
      off();
      offStudy();
    };
  }, [emote]);
}

/** 탭을 닫으면 작업을 멈춘다 (브라우저가 닫히는 중에도 보내지는 sendBeacon, 토큰은 미리 받아 둔다) */
export function usePauseOnLeave() {
  useEffect(() => {
    let token: string | null = null;
    const refresh = () =>
      auth.currentUser
        ?.getIdToken()
        .then((t) => (token = t))
        .catch(() => {});
    refresh();
    const t = setInterval(refresh, 10 * 60_000);
    const onHide = () => {
      const sess = useStudyStore.getState().session;
      if (!token || sess?.status !== 'active') return;
      navigator.sendBeacon(LEAVE_URL, JSON.stringify({ token, sessionId: sess.id }));
    };
    window.addEventListener('pagehide', onHide);
    return () => {
      clearInterval(t);
      window.removeEventListener('pagehide', onHide);
    };
  }, []);
}

const PROJECT = import.meta.env.VITE_FB_PROJECT_ID || 'demo-doit';
const LEAVE_URL = useEmulators
  ? `http://127.0.0.1:5001/${PROJECT}/asia-northeast3/pauseOnLeave`
  : `https://asia-northeast3-${PROJECT}.cloudfunctions.net/pauseOnLeave`;
