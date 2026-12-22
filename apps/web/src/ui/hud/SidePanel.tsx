import { useEffect, useMemo, useState } from 'react';
import { collection, documentId, getDocs, query, where } from 'firebase/firestore';
import { cafeOf, normalizeAppearance } from '@doit/shared';
import { db } from '../../firebase/client';
import type { UserDoc } from '../../firebase/types';
import type { PresenceState } from '../../multiplayer/presence';
import { useAuthStore } from '../../stores/auth';
import { useGameStore } from '../../stores/game';
import { useRoomStore } from '../../stores/room';
import { useStudyStore } from '../../stores/study';
import { AvatarCanvas } from '../AvatarCanvas';
import { AutoDetectBody, useAutoDetectFirstOpen } from './AutoDetectCard';

type Tab = 'people' | 'auto';

/**
 * 오른쪽 위: 접힌 상태에선 "N명" 버튼만, 누르면 인원 / 자동 감지 탭.
 * 처음 들어온 사람에게는 한 번 자동 감지 탭을 열어 권한을 안내한다.
 */
export function SidePanel() {
  const { firstTime, markSeen } = useAutoDetectFirstOpen();
  const [open, setOpen] = useState(firstTime);
  const [tab, setTab] = useState<Tab>(firstTime ? 'auto' : 'people');
  const others = useRoomStore((s) => s.others);
  const online = Object.values(others).filter((o) => !o.offlineAt).length + 1;

  const close = () => {
    setOpen(false);
    markSeen();
  };

  if (!open)
    return (
      <button
        onClick={() => {
          setTab('people');
          setOpen(true);
        }}
        className="panel pointer-events-auto flex items-center gap-2 px-3 py-1.5 text-xs text-muted outline-none hover:text-text"
        title="지금 같은 곳(우리 반 카페 또는 광장)에 있는 사람"
      >
        <i className="h-1.5 w-1.5 rounded-full bg-ok shadow-[0_0_6px_#7ad38c]" />
        {online}명
      </button>
    );

  return (
    <div className="panel pointer-events-auto w-[min(88vw,300px)] px-4 py-3">
      <div className="flex items-center justify-between">
        <div className="flex gap-1">
          {(
            [
              ['people', `인원 ${online}`],
              ['auto', '자동 감지'],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              onClick={() => setTab(k)}
              className={`rounded-[3px] px-2 py-1 text-[12px] outline-none ${tab === k ? 'bg-white/10 text-text' : 'text-dim hover:text-muted'}`}
            >
              {label}
            </button>
          ))}
        </div>
        <button onClick={close} className="text-xs text-dim outline-none hover:text-muted">
          닫기
        </button>
      </div>
      <div className="mt-2.5">{tab === 'people' ? <People /> : <AutoDetectBody />}</div>
    </div>
  );
}

interface Row {
  uid: string;
  name: string;
  /** 다른 반 사람이면 반 이름 (광장에서 "민수 · 1반") */
  cls?: string;
  appearance: ReturnType<typeof normalizeAppearance>;
  level: number | null;
  streak: number | null;
  status: string;
  tone: 'work' | 'rest' | 'sleep' | 'here' | 'off';
  me: boolean;
}

function statusOf(p: Pick<PresenceState, 'state' | 'pose' | 'floor' | 'offlineAt'>): Pick<Row, 'status' | 'tone'> {
  if (p.offlineAt) return { status: '나감 · 2층에서 자는 중', tone: 'off' };
  if (p.pose === 'sleep' || p.pose === 'lie' || p.pose === 'lean') return { status: '자는 중', tone: 'sleep' };
  if (p.state === 'studying') return { status: '작업 중', tone: 'work' };
  if (p.state === 'break') return { status: '쉬는 중', tone: 'rest' };
  const floor = p.floor ?? 1;
  return { status: floor === 0 ? '광장에 있음' : floor === 2 ? '2층에 있음' : floor === 3 ? '회의룸에 있음' : '카페에 있음', tone: 'here' };
}

const TONE: Record<Row['tone'], string> = {
  work: 'bg-ok shadow-[0_0_6px_#7ad38c]',
  rest: 'bg-[#ffba78]',
  sleep: 'bg-[#8aa0d8]',
  here: 'bg-white/50',
  off: 'bg-white/15',
};

/**
 * 우리 반 멤버 전체 + 지금 같은 방(우리 반 카페 또는 광장)에 있는 사람.
 * 접속한 사람 먼저(작업 중 → 쉬는 중 → 자는 중), 그다음 오프라인. 광장의 다른 반 사람은 "· 1반" 처럼 반을 붙인다
 */
function People() {
  const { uid: myUid, profile, clazz } = useAuthStore();
  const others = useRoomStore((s) => s.others);
  const myPose = useGameStore((s) => s.pos.pose);
  const myFloor = useGameStore((s) => s.floor);
  const mySess = useStudyStore((s) => s.session?.status);
  const [users, setUsers] = useState<Record<string, UserDoc>>({});
  const [openUid, setOpenUid] = useState<string | null>(null);

  // 멤버 프로필(레벨·연속 기록)은 열 때 한 번 읽는다 (30명씩 나눠서)
  const memberKey = (clazz?.memberUids ?? []).join(',');
  useEffect(() => {
    const ids = clazz?.memberUids ?? [];
    let alive = true;
    (async () => {
      const out: Record<string, UserDoc> = {};
      for (let i = 0; i < ids.length; i += 30) {
        const snap = await getDocs(query(collection(db, 'users'), where(documentId(), 'in', ids.slice(i, i + 30)))).catch(() => null);
        snap?.forEach((d) => (out[d.id] = d.data() as UserDoc));
      }
      if (alive) setUsers(out);
    })();
    return () => {
      alive = false;
    };
  }, [memberKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const rows = useMemo(() => {
    const list: Row[] = [];
    const seen = new Set<string>();
    if (myUid && profile) {
      seen.add(myUid);
      list.push({
        uid: myUid,
        name: profile.name,
        appearance: normalizeAppearance(profile.appearance),
        level: profile.level,
        streak: profile.streak,
        me: true,
        ...statusOf({ state: mySess === 'active' ? 'studying' : mySess === 'paused' ? 'break' : 'idle', pose: myPose, floor: myFloor }),
      });
    }
    for (const [uid, p] of Object.entries(others)) {
      seen.add(uid);
      const u = users[uid];
      const cls = p.classId && p.classId !== profile?.classId ? cafeOf(p.classId)?.short : undefined;
      list.push({ uid, name: p.name, cls, appearance: p.appearance, level: u?.level ?? null, streak: u?.streak ?? null, me: false, ...statusOf(p) });
    }
    for (const [uid, u] of Object.entries(users)) {
      if (seen.has(uid)) continue;
      // 내가 광장에 있으면 카페 안에 있는 친구는 안 보이므로 오프라인이라고 단정하지 않는다
      list.push({ uid, name: u.name, appearance: normalizeAppearance(u.appearance), level: u.level, streak: u.streak, me: false, status: myFloor === 0 ? '광장에 없음' : '오프라인', tone: 'off' });
    }
    const order: Row['tone'][] = ['work', 'rest', 'here', 'sleep', 'off'];
    return list.sort((a, b) => Number(b.me) - Number(a.me) || order.indexOf(a.tone) - order.indexOf(b.tone) || a.name.localeCompare(b.name));
  }, [myUid, profile, others, users, myPose, myFloor, mySess]);

  return (
    <ul className="-mx-1 max-h-[min(60vh,420px)] space-y-0.5 overflow-y-auto">
      {rows.map((r) => (
        <li key={r.uid}>
          <button
            onClick={() => setOpenUid(openUid === r.uid ? null : r.uid)}
            className={`flex w-full items-center gap-2.5 rounded-[4px] px-1 py-1 text-left outline-none hover:bg-white/[0.05] ${r.tone === 'off' ? 'opacity-55' : ''}`}
          >
            <span className="grid h-8 w-8 shrink-0 place-items-center overflow-hidden rounded-[4px] bg-black/25">
              <AvatarCanvas appearance={r.appearance} size={30} crop="head" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-baseline gap-1.5">
                <span className="truncate text-[13px] text-text">
                  {r.name}
                  {r.cls && <span className="text-muted"> · {r.cls}</span>}
                </span>
                {r.me && <span className="text-[10px] text-[#ffba78]">나</span>}
                {r.level !== null && <span className="text-[10px] text-dim">Lv.{r.level}</span>}
              </span>
              <span className="flex items-center gap-1.5 text-[11px] text-muted">
                <i className={`h-1.5 w-1.5 rounded-full ${TONE[r.tone]}`} />
                {r.status}
              </span>
            </span>
          </button>
          {openUid === r.uid && (
            <div className="mx-1 mb-1 flex gap-4 rounded-[4px] bg-black/20 px-3 py-2 text-[11px] text-muted">
              <span>레벨 {r.level ?? '-'}</span>
              <span>연속 {r.streak ?? 0}일</span>
              {users[r.uid] && <span>스탯 합 {Object.values(users[r.uid]!.stats ?? {}).reduce((a, b) => a + b, 0)}</span>}
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}
