import { isCafeId } from '@doit/shared';
import { useEffect } from 'react';
import { buildCafe } from '../game/world/cafe';
import { FACING_ANGLE } from '../game/avatar/model';
import type { Seat } from '../game/world/types';
import { call } from '../firebase/api';
import { gameEvents, useGameStore } from '../stores/game';
import { useAuthStore } from '../stores/auth';
import { useAutoStore, type DeskCategory, type ExtCategory } from '../stores/auto';
import { useRoomStore } from '../stores/room';
import { useStudyStore } from '../stores/study';
import { studyAction } from './useStudySession';
import { useTaskStore } from '../stores/task';

/** 딴짓 사이트·앱을 이만큼 계속 보고 있으면 잔다 */
const PLAY_AFTER_MS = 10 * 60_000;
/** 작업 사이트를 이만큼 보고 있으면 알아서 작업을 시작한다 */
const WORK_AFTER_MS = 10_000;
/** 컴퓨터를 이만큼 안 만지면 자리 비움 (Idle Detection 최소 1분) */
const IDLE_THRESHOLD_MS = 5 * 60_000;

type Want = 'here' | 'pause' | 'work' | 'keep';

/**
 * 지금 무엇을 하고 있는지 보고 캐릭터 상태를 알아서 바꾼다.
 * - 컴퓨터를 5분 넘게 안 만지거나 화면이 잠기면: 작업만 멈춘다 (자러 가지는 않음)
 * - 유튜브·디스코드 같은 딴짓을 10분 넘게 하면: 작업만 멈춘다
 * - (확장 프로그램) Doit 을 안 보고 GitHub·백준 같은 작업 탭을 보고 있으면: 1층 빈자리에 앉아 작업을 시작한다
 * - 다른 창·탭을 보는 것만으로는 그대로 둔다. Doit 탭을 닫으면 작업을 멈추고 2층에서 잔다 (usePresence)
 * 탭이 숨겨지면 게임 루프가 멈추므로, 걸어가는 대신 상태만 바꿔서 다른 사람들에게 보이게 한다. 돌아오면 그 자리에서 일어난다.
 */
export function useAutoPresence() {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    let pending: Want | null = null;

    const want = (): { w: Want; after: number } => {
      const { idle, ext, desk } = useAutoStore.getState();
      const hidden = document.visibilityState === 'hidden';
      const working = useStudyStore.getState().session?.status === 'active';
      // 데스크톱 도우미가 앱을 알려 주면 그걸 쓰고, 브라우저가 앞이면 탭 종류(확장 프로그램)를 쓴다
      const cat = desk && desk !== 'browser' ? desk : ext;
      // 자러 가는 건 탭을 닫을 때뿐이다 (usePresence 의 onDisconnect). 딴짓·자리 비움이면 작업만 멈춘다
      if ((idle || cat === 'play') && working) return { w: 'pause', after: idle ? 0 : PLAY_AFTER_MS };
      // 작업 앱(IDE 등)이 앞에 있으면 Doit 탭이 뒤에 보이고 있어도 작업으로 친다
      // 반이 없으면(광장만) 자동으로 카페에 앉힐 수 없다
      const hasClass = isCafeId(useAuthStore.getState().profile?.classId);
      if (cat === 'work' && !working && hasClass && (hidden || desk === 'work')) return { w: 'work', after: WORK_AFTER_MS };
      if (!hidden) return { w: 'here', after: 0 };
      // 창을 바꾸는 것만으로는 자지 않는다. 자러 가는 건 탭을 닫을 때 (usePresence 의 onDisconnect)
      return { w: 'keep', after: 0 };
    };

    const apply = (w: Want) => {
      const g = useGameStore.getState();
      if (w === 'here') {
        if (g.away) {
          useGameStore.setState({ away: false, arrivedVia: 'wake', seatId: null });
          gameEvents.emit('restartScene');
        }
      } else if (w === 'pause') {
        const sess = useStudyStore.getState().session;
        if (sess?.status === 'active' && !useStudyStore.getState().busy) studyAction(() => call('pauseSession', { sessionId: sess.id }), 'paused');
      } else if (w === 'work') {
        if (useStudyStore.getState().busy) return;
        const seat = g.away && g.floor === 1 && g.seatId ? null : freeSeat(buildCafe().seats, 1);
        if (seat) placeAt(seat, 1, 'work');
        const sess = useStudyStore.getState().session;
        if (!sess) studyAction(() => call('startSession', useTaskStore.getState()), 'active');
        else if (sess.status === 'paused') studyAction(() => call('resumeSession', { sessionId: sess.id }), 'active');
      }
    };

    const evaluate = () => {
      const { w, after } = want();
      if (w === pending) return;
      pending = w;
      if (timer) clearTimeout(timer);
      timer = null;
      if (w === 'keep') return;
      if (after === 0) apply(w);
      else
        timer = setTimeout(() => {
          timer = null;
          apply(w);
        }, after);
    };

    document.addEventListener('visibilitychange', evaluate);
    const offAuto = useAutoStore.subscribe(evaluate);
    // 작업이 끝나거나 멈추면(숨겨진 채로) 다시 따져 본다
    const offStudy = useStudyStore.subscribe((s, prev) => s.session?.status !== prev.session?.status && evaluate());
    const offExt = listenExtension();
    const offDesk = listenDesktop();
    startIdleDetection();
    evaluate();
    return () => {
      document.removeEventListener('visibilitychange', evaluate);
      offAuto();
      offStudy();
      offExt();
      offDesk();
      stopIdle?.abort();
      stopIdle = null;
      if (timer) clearTimeout(timer);
    };
  }, []);
}

function freeSeat(seats: Seat[], floor: 0 | 1 | 2) {
  const others = Object.values(useRoomStore.getState().others);
  const taken = new Set(others.filter((o) => (o.floor ?? 1) === floor && o.pose !== 'walk' && o.pose !== 'stand').map((o) => `${Math.floor(o.col)},${Math.floor(o.row)}`));
  const free = seats.filter((s) => !taken.has(`${s.col},${s.row}`));
  return free[Math.floor(Math.random() * free.length)] ?? null;
}

function placeAt(seat: Seat, floor: 0 | 1 | 2, pose: 'work') {
  useGameStore.setState({
    away: true,
    floor,
    seatId: seat.id,
    zone: seat.zone,
    wakeAt: { col: seat.col, row: seat.row, facing: seat.facing, seated: floor === 1 },
    pos: { col: seat.col + 0.5, row: seat.row + 0.5, facing: seat.facing, angle: FACING_ANGLE[seat.facing], pose },
  });
}

// ── 확장 프로그램 ─────────────────────────────────────
const CATS: ExtCategory[] = ['work', 'play', 'other', 'doit', 'outside'];

function listenExtension() {
  const onMsg = (e: MessageEvent) => {
    if (e.source !== window || e.data?.__doitExt !== 1) return;
    const cat = e.data.cat as ExtCategory;
    if (CATS.includes(cat) && useAutoStore.getState().ext !== cat) useAutoStore.setState({ ext: cat });
  };
  window.addEventListener('message', onMsg);
  // 페이지가 늦게 떴을 때를 위해 지금 상태를 물어본다
  window.postMessage({ __doitPage: 1, ask: true }, location.origin);
  return () => window.removeEventListener('message', onMsg);
}

// ── 데스크톱 도우미 (127.0.0.1) ─────────────────────────
const DESK_URL = 'http://127.0.0.1:47613';
const DESK_CATS: DeskCategory[] = ['work', 'play', 'other', 'browser'];

/**
 * 도우미가 켜져 있으면 이벤트 스트림으로 받는다 (숨겨진 탭에서도 바로 온다).
 * 꺼져 있으면 30초마다 조용히 다시 확인한다 (EventSource 의 3초 재시도로 콘솔을 어지럽히지 않게).
 */
function listenDesktop() {
  let es: EventSource | null = null;
  let probe: ReturnType<typeof setTimeout> | null = null;
  let stopped = false;
  const set = (desk: DeskCategory | null) => useAutoStore.getState().desk !== desk && useAutoStore.setState({ desk });
  const tryConnect = async () => {
    probe = null;
    if (stopped) return;
    const ok = await fetch(`${DESK_URL}/state`, { cache: 'no-store' })
      .then((r) => r.ok)
      .catch(() => false);
    if (stopped) return;
    if (!ok) {
      probe = setTimeout(tryConnect, 30_000);
      return;
    }
    es = new EventSource(`${DESK_URL}/events`);
    es.onmessage = (e) => {
      try {
        const cat = JSON.parse(e.data).cat as DeskCategory;
        if (DESK_CATS.includes(cat)) set(cat);
      } catch {
        /* 무시 */
      }
    };
    es.onerror = () => {
      es?.close();
      es = null;
      set(null);
      if (!stopped) probe = setTimeout(tryConnect, 30_000);
    };
  };
  tryConnect();
  return () => {
    stopped = true;
    es?.close();
    if (probe) clearTimeout(probe);
    set(null);
  };
}

// ── 컴퓨터 자리 비움 (Idle Detection API) ─────────────────
interface IdleDetectorLike extends EventTarget {
  userState: 'active' | 'idle' | null;
  screenState: 'locked' | 'unlocked' | null;
  start(o: { threshold: number; signal: AbortSignal }): Promise<void>;
}
type IdleCtor = { new (): IdleDetectorLike; requestPermission(): Promise<'granted' | 'denied'> };
const Idle = (window as unknown as { IdleDetector?: IdleCtor }).IdleDetector;
let stopIdle: AbortController | null = null;

async function startIdleDetection() {
  if (!Idle) return useAutoStore.setState({ idlePerm: 'unsupported' });
  const perm = await navigator.permissions.query({ name: 'idle-detection' as PermissionName }).catch(() => null);
  const state = perm?.state ?? 'prompt';
  useAutoStore.setState({ idlePerm: state });
  if (state !== 'granted' || stopIdle) return;
  stopIdle = new AbortController();
  const d = new Idle();
  const update = () => {
    const idle = d.userState === 'idle' || d.screenState === 'locked';
    if (useAutoStore.getState().idle !== idle) useAutoStore.setState({ idle });
  };
  d.addEventListener('change', update);
  await d.start({ threshold: IDLE_THRESHOLD_MS, signal: stopIdle.signal }).catch(() => {
    stopIdle = null;
  });
}

/** 버튼을 눌렀을 때만 부를 수 있다 (브라우저 규칙) */
export async function enableIdleDetection() {
  if (!Idle) return;
  const r = await Idle.requestPermission().catch(() => 'denied' as const);
  useAutoStore.setState({ idlePerm: r });
  if (r === 'granted') startIdleDetection();
}
