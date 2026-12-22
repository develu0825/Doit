import { useEffect, useMemo, useState } from 'react';
import { collection, doc, getDoc, getDocs, limit, orderBy, query, where } from 'firebase/firestore';
import { CATEGORIES, RUN_GAP_GRACE_SEC, RUN_REWARD_SEC, TIMELINE_SLOTS, TIMELINE_SLOT_SEC, dateKeyKST, type Category } from '@doit/shared';
import { db } from '../../firebase/client';
import type { SessionDoc } from '../../firebase/types';
import { useMyToday } from '../../hooks/useMyToday';
import { useAuthStore } from '../../stores/auth';
import { gameEvents, useGameStore } from '../../stores/game';
import { CATEGORY_ICON, Icon } from '../Icon';
import { Button, Modal } from '../kit';

const hex = (c: number) => '#' + c.toString(16).padStart(6, '0');

function dur(sec: number) {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  if (h) return `${h}시간 ${m}분`;
  if (m) return `${m}분`;
  return `${Math.floor(sec)}초`;
}

/** 작업 이름에서 기술 스택 키워드를 뽑는다 */
const STACK = [
  ['React', /react|리액트/i],
  ['TypeScript', /typescript|\bts\b|타입스크립트/i],
  ['JavaScript', /javascript|\bjs\b|자바스크립트/i],
  ['Spring', /spring|스프링/i],
  ['Java', /\bjava\b|자바(?!스크립트)/i],
  ['Kotlin', /kotlin|코틀린/i],
  ['Python', /python|파이썬/i],
  ['Node', /node|노드/i],
  ['Flutter', /flutter|플러터/i],
  ['Swift', /swift|스위프트/i],
  ['Unity', /unity|유니티/i],
  ['C/C++', /c\+\+|\bc언어|씨언어/i],
  ['SQL', /sql|데이터베이스|db\b/i],
  ['Docker', /docker|도커/i],
  ['AWS', /aws/i],
  ['Figma', /figma|피그마/i],
  ['알고리즘', /알고리즘|백준|코테|leetcode|프로그래머스/i],
  ['Git', /\bgit\b|깃/i],
] as const;

interface DayRow {
  date: string;
  label: string;
  sec: number;
}

/** 타이머를 누르면 여는 상세 기록 */
export function StatsWindow({ onClose }: { onClose: () => void }) {
  const { uid, profile } = useAuthStore();
  const { totalSec, timeline, byCategory } = useMyToday();
  const seated = useGameStore((s) => !!s.seatId);
  const [week, setWeek] = useState<DayRow[]>([]);
  const [recent, setRecent] = useState<(SessionDoc & { id: string })[]>([]);

  useEffect(() => {
    if (!uid) return;
    // 최근 7일: 문서 id 가 uid_날짜 라서 바로 읽는다 (인덱스 없이)
    const days = Array.from({ length: 7 }, (_, i) => {
      const ms = Date.now() - (6 - i) * 86400000;
      const d = new Date(ms + 9 * 3600 * 1000);
      return { date: dateKeyKST(ms), label: i === 6 ? '오늘' : '일월화수목금토'[d.getUTCDay()]! };
    });
    Promise.all(days.map((d) => getDoc(doc(db, 'dailyStats', `${uid}_${d.date}`)))).then((snaps) =>
      setWeek(days.map((d, i) => ({ ...d, sec: (snaps[i]!.get('totalSec') as number | undefined) ?? 0 }))),
    );
    getDocs(query(collection(db, 'sessions'), where('uid', '==', uid), orderBy('startedAt', 'desc'), limit(30)))
      .then((snap) => setRecent(snap.docs.map((d) => ({ id: d.id, ...(d.data() as SessionDoc) }))))
      .catch(() => setRecent([]));
  }, [uid]);

  const stack = useMemo(() => {
    const count = new Map<string, number>();
    for (const s of recent) for (const [name, re] of STACK) if (re.test(s.title ?? '')) count.set(name, (count.get(name) ?? 0) + (s.validSec || 1));
    return [...count.entries()].sort((a, b) => b[1] - a[1]).map(([n]) => n);
  }, [recent]);

  const cats = (Object.keys(CATEGORIES) as Category[]).map((c) => ({ c, sec: byCategory[c] ?? 0 })).filter((x) => x.sec > 0);
  const catTotal = cats.reduce((a, x) => a + x.sec, 0);
  const weekMax = Math.max(1, ...week.map((d) => d.sec));
  const weekSum = week.reduce((a, d) => a + d.sec, 0);
  const kst = new Date(Date.now() + 9 * 3600 * 1000);
  // 연속 작업: 마지막 작업 후 30분 넘게 쉬었으면 끊긴 것으로 보여 준다
  const run = profile?.run && Date.now() - profile.run.lastAtMs <= RUN_GAP_GRACE_SEC * 1000 ? profile.run.sec : 0;
  const nowSlot = Math.floor((kst.getUTCHours() * 3600 + kst.getUTCMinutes() * 60) / TIMELINE_SLOT_SEC);

  return (
    <Modal onClose={onClose} title="오늘의 기록">
      <div className="w-[min(90vw,560px)] space-y-5">
        {/* 요약 */}
        <div className="flex items-end justify-between">
          <div>
            <div className="label">오늘 작업 시간</div>
            <div className="font-[family-name:var(--font-pixel-big)] text-3xl text-accent-soft">{dur(totalSec)}</div>
          </div>
          <div className="flex gap-4 text-right text-xs text-muted">
            <div>
              <div className="label">이번 주</div>
              <div className="text-text">{dur(weekSum)}</div>
            </div>
            <div>
              <div className="label">연속</div>
              <div className="flex items-center justify-end gap-1 text-text">
                <Icon name="fire" size={12} className="text-accent" />
                {profile?.streak ?? 0}일
              </div>
            </div>
            <div>
              <div className="label">레벨</div>
              <div className="text-text">Lv.{profile?.level ?? 1}</div>
            </div>
          </div>
        </div>

        {/* 연속 작업 → 스탯 포인트 */}
        <div>
          <div className="mb-1.5 flex items-baseline justify-between">
            <span className="label">연속 작업</span>
            <span className="text-[11px] text-dim">3시간마다 스탯 포인트 1 · 30분까지 쉬어도 이어져요</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-white/[0.06]">
            <div className="h-full rounded-full bg-accent" style={{ width: `${(run / RUN_REWARD_SEC) * 100}%` }} />
          </div>
          <div className="mt-1 text-right text-[11px] text-muted">
            {dur(run)} / 3시간
          </div>
        </div>

        {/* 24시간 타임라인 */}
        <div>
          <div className="label mb-1.5">24시간 타임라인</div>
          <div className="flex h-6 overflow-hidden rounded bg-white/[0.06]">
            {Array.from({ length: TIMELINE_SLOTS }, (_, i) => {
              const v = timeline[String(i)] ?? 0;
              const a = Math.min(1, v / TIMELINE_SLOT_SEC);
              return (
                <i
                  key={i}
                  title={`${String(Math.floor(i / 6)).padStart(2, '0')}:${String((i % 6) * 10).padStart(2, '0')} · ${dur(v)}`}
                  className="h-full flex-1"
                  style={{ background: a > 0 ? `rgba(255,186,120,${0.55 + a * 0.45})` : i === nowSlot ? 'rgba(255,255,255,0.22)' : undefined, borderRight: i % 6 === 5 ? '1px solid rgba(0,0,0,0.25)' : undefined }}
                />
              );
            })}
          </div>
          <div className="mt-1 flex justify-between text-[10px] text-dim">
            {[0, 3, 6, 9, 12, 15, 18, 21, 24].map((h) => (
              <span key={h}>{h}</span>
            ))}
          </div>
        </div>

        {/* 종류별 */}
        <div>
          <div className="label mb-1.5">종류별</div>
          {catTotal === 0 ? (
            <div className="text-xs text-dim">아직 오늘 작업이 없어요</div>
          ) : (
            <>
              <div className="flex h-2.5 overflow-hidden rounded-full">
                {cats.map(({ c, sec }) => (
                  <i key={c} style={{ width: `${(sec / catTotal) * 100}%`, background: hex(CATEGORIES[c].color) }} />
                ))}
              </div>
              <div className="mt-2 flex flex-wrap gap-3 text-xs text-muted">
                {cats.map(({ c, sec }) => (
                  <span key={c} className="flex items-center gap-1">
                    <Icon name={CATEGORY_ICON[c]} size={12} />
                    {CATEGORIES[c].label} {dur(sec)}
                  </span>
                ))}
              </div>
            </>
          )}
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          {/* 최근 7일 */}
          <div>
            <div className="label mb-1.5">최근 7일</div>
            <div className="flex h-24 items-end gap-1.5">
              {week.map((d) => (
                <div key={d.date} className="flex flex-1 flex-col items-center gap-1" title={dur(d.sec)}>
                  <div className="w-full rounded-t bg-accent/70" style={{ height: `${Math.max(2, (d.sec / weekMax) * 72)}px`, opacity: d.label === '오늘' ? 1 : 0.6 }} />
                  <span className={`text-[10px] ${d.label === '오늘' ? 'text-accent-soft' : 'text-dim'}`}>{d.label}</span>
                </div>
              ))}
            </div>
          </div>

          {/* 내 스택 */}
          <div>
            <div className="label mb-1.5">내 스택</div>
            {stack.length ? (
              <div className="flex flex-wrap gap-1.5">
                {stack.map((n) => (
                  <span key={n} className="chip on cursor-default">
                    {n}
                  </span>
                ))}
              </div>
            ) : (
              <div className="text-xs leading-5 text-dim">작업 이름에 쓴 기술(React, Spring, Python…)이 여기에 모여요</div>
            )}
          </div>
        </div>

        {/* 최근 작업 */}
        <div>
          <div className="label mb-1.5">최근 작업</div>
          <ul className="max-h-40 space-y-1 overflow-auto pr-1">
            {recent.slice(0, 8).map((s) => {
              const cat = CATEGORIES[s.category] ?? CATEGORIES.etc;
              const t = s.startedAt?.toDate?.();
              return (
                <li key={s.id} className="flex items-center gap-2 rounded-md bg-white/[0.03] px-2.5 py-1.5 text-xs">
                  <Icon name={CATEGORY_ICON[s.category] ?? 'more'} size={12} className="shrink-0" />
                  <span className="min-w-0 flex-1 truncate" style={{ color: hex(cat.color) }}>
                    {s.title}
                  </span>
                  <span className="text-dim">{t ? `${t.getMonth() + 1}/${t.getDate()} ${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}` : ''}</span>
                  <span className="w-16 text-right text-muted tabular-nums">{dur(s.validSec)}</span>
                </li>
              );
            })}
            {!recent.length && <li className="text-xs text-dim">아직 기록이 없어요</li>}
          </ul>
        </div>

        {!seated && (
          <Button
            className="w-full"
            icon="play"
            onClick={() => {
              onClose();
              gameEvents.emit('goSeat');
            }}
          >
            가까운 자리에 앉아서 시작하기
          </Button>
        )}
      </div>
    </Modal>
  );
}
