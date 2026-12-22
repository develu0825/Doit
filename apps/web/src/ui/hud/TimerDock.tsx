import { useEffect, useState } from 'react';
import { TIMELINE_SLOTS, TIMELINE_SLOT_SEC } from '@doit/shared';
import { useMyToday } from '../../hooks/useMyToday';
import { useStudyStore } from '../../stores/study';

function hms(sec: number) {
  const s = Math.max(0, Math.floor(sec));
  return [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60].map((n) => String(n).padStart(2, '0')).join(':');
}

/**
 * 화면 아래 작업 타이머: 오늘 작업한 시간 + 하루 24시간 타임라인.
 * 앉으면 자동으로 흐르고 움직이면 멈춘다. 누르면 가장 가까운 빈자리로 가서 앉는다.
 */
export function TimerDock({ onOpen }: { onOpen: () => void }) {
  const { totalSec, timeline } = useMyToday();
  const session = useStudyStore((s) => s.session);
  const [now, setNow] = useState(Date.now());
  const optimistic = useStudyStore((s) => s.optimistic);
  // 서버 답을 기다리는 동안은 누른 대로 먼저 보여 준다
  const active = optimistic ? optimistic.status === 'active' : session?.status === 'active';

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  // 서버에 아직 반영 안 된 진행분 (마지막 heartbeat 이후, 서버와 같은 상한)
  const since = optimistic?.status === 'active' && session?.status !== 'active' ? optimistic.at : session?.lastBeat.toMillis();
  const pending = active && since ? Math.min(150, Math.max(0, (now - since) / 1000)) : 0;
  const kst = new Date(now + 9 * 3600 * 1000);
  const nowSlot = Math.floor((kst.getUTCHours() * 3600 + kst.getUTCMinutes() * 60) / TIMELINE_SLOT_SEC);

  const day = `${kst.getUTCMonth() + 1}월 ${kst.getUTCDate()}일 (${'일월화수목금토'[kst.getUTCDay()]})`;

  return (
    <button
      onClick={onOpen}
      title="눌러서 자세한 기록 보기"
      className="panel pointer-events-auto w-[min(92vw,420px)] px-4 py-3 text-left outline-none focus:outline-none focus-visible:ring-1 focus-visible:ring-white/20"
    >
      <div className="flex items-center justify-between gap-3">
        <i className={`h-2 w-2 rounded-full ${active ? 'bg-ok shadow-[0_0_8px_#7ad38c]' : 'bg-white/25'}`} title={active ? '작업 중' : '멈춤'} />
        <div className="text-[11px] text-muted">{day}</div>
      </div>
      <div className={`mt-1 font-[family-name:var(--font-pixel-big)] text-2xl tabular-nums ${active ? 'text-text' : 'text-muted'}`}>{hms(totalSec + pending)}</div>
      {/* 하루 24시간: 10분 칸 144개 */}
      <div className="mt-2 flex h-3 overflow-hidden rounded-[3px] bg-white/[0.06]">
        {Array.from({ length: TIMELINE_SLOTS }, (_, i) => {
          const v = (timeline[String(i)] ?? 0) + (i === nowSlot ? pending : 0);
          const a = Math.min(1, v / TIMELINE_SLOT_SEC);
          return (
            <i
              key={i}
              className="h-full flex-1"
              // 작업한 칸은 연한 주황 (조금만 해도 보이게, 많이 할수록 진하게)
              style={{ background: a > 0 ? `rgba(255,186,120,${0.55 + a * 0.45})` : i === nowSlot ? 'rgba(255,255,255,0.22)' : undefined }}
            />
          );
        })}
      </div>
      <div className="mt-1 flex justify-between text-[9px] text-dim">
        {['0', '6', '12', '18', '24'].map((h) => (
          <span key={h}>{h}</span>
        ))}
      </div>
    </button>
  );
}
