import { useState } from 'react';
import { leaveAndSignOut } from '../../hooks/usePresence';
import { CAFES, cafeOf, isCafeId, STATS, STAT_DESC, STAT_LABELS, levelFromXp, normalizeAppearance, normalizeDesk, statLevelFromMinutes, totalStat, type Appearance, type CafeId, type Desk, type Stat } from '@doit/shared';
import { call, errorMessage } from '../../firebase/api';
import { useAuthStore } from '../../stores/auth';
import type { Facing } from '../../game/avatar/model';
import { AvatarCanvas } from '../AvatarCanvas';
import { AppearanceEditor } from '../AppearanceEditor';
import { DeskPicker } from '../DeskPicker';
import { Icon, STAT_ICON } from '../Icon';
import { Bar, Button, Modal } from '../kit';

const FACINGS: Facing[] = ['pr', 'pc', 'nr', 'nc'];

export function CharacterWindow({ onClose }: { onClose: () => void }) {
  const { uid, profile } = useAuthStore();
  const [tab, setTab] = useState<'stats' | 'look' | 'desk'>('stats');
  const [look, setLook] = useState<Appearance>(() => normalizeAppearance(profile?.appearance));
  const [desk, setDesk] = useState<Desk>(() => normalizeDesk(profile?.desk));
  const [facing, setFacing] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** 반 바꾸기: 고른 반 (한 번 더 눌러야 실제로 옮긴다) */
  const [moveTo, setMoveTo] = useState<CafeId | null>(null);
  if (!profile || !uid) return null;

  const { level, xpInLevel, xpNeeded } = levelFromXp(profile.xp);
  const maxStat = Math.max(10, ...STATS.map((s) => totalStat(s, profile)));
  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const lookChanged = JSON.stringify(look) !== JSON.stringify(normalizeAppearance(profile.appearance));
  const savedDesk = normalizeDesk(profile.desk);
  const deskChanged = desk.laptop !== savedDesk.laptop || desk.drink !== savedDesk.drink;

  return (
    <Modal onClose={onClose} title="캐릭터">
      <div className="grid w-[min(88vw,600px)] gap-5 sm:grid-cols-[180px_1fr]">
        <div className="flex flex-col items-center">
          <button onClick={() => setFacing((f) => f + 1)} title="눌러서 돌려보기" className="rounded-xl bg-black/25 p-1 ring-1 ring-line">
            <AvatarCanvas appearance={tab === 'look' ? look : normalizeAppearance(profile.appearance)} equipped={profile.equipped} size={168} facing={FACINGS[facing % 4]} />
          </button>
          <div className="mt-3 font-bold">{profile.name}</div>
          <div className="text-xs text-accent-soft">Lv.{level}</div>
          <div className="mt-2 w-full">
            <Bar value={xpInLevel} max={xpNeeded} />
            <div className="mt-1 text-right text-[11px] text-dim">
              {xpInLevel} / {xpNeeded}
            </div>
          </div>
          <div className="mt-2 flex w-full justify-around text-xs text-muted">
            <span className="flex items-center gap-1">
              <Icon name="coins" size={14} className="text-accent-soft" />
              {Math.floor(profile.coins)}
            </span>
            <span className="flex items-center gap-1">
              <Icon name="fire" size={14} className="text-accent" />
              {profile.streak}일 연속
            </span>
          </div>
        </div>

        <div>
          <div className="mb-4 flex gap-1.5">
            <button className={`chip ${tab === 'stats' ? 'on' : ''}`} onClick={() => setTab('stats')}>
              스탯
            </button>
            <button className={`chip ${tab === 'look' ? 'on' : ''}`} onClick={() => setTab('look')}>
              외형
            </button>
            <button className={`chip ${tab === 'desk' ? 'on' : ''}`} onClick={() => setTab('desk')}>
              책상
            </button>
          </div>

          {tab === 'stats' ? (
            <>
              {/* 반 바꾸기: 반을 고르고 "반 바꾸기" 를 한 번 더 눌러야 옮긴다 */}
              <div className="mb-4 rounded-[4px] bg-black/20 px-3 py-2">
                <div className="mb-1.5 flex items-baseline justify-between text-xs">
                  <span className="text-dim">우리 반</span>
                  <span className="text-text">{cafeOf(profile.classId)?.name ?? '반 없음'}</span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {CAFES.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      disabled={busy}
                      title={c.name}
                      className={`chip ${(moveTo ?? profile.classId) === c.id ? 'on' : ''}`}
                      onClick={() => setMoveTo(c.id === profile.classId ? null : c.id)}
                    >
                      {c.short}
                    </button>
                  ))}
                  {moveTo && isCafeId(moveTo) && moveTo !== profile.classId && (
                    <Button
                      size="sm"
                      disabled={busy}
                      onClick={() =>
                        run(async () => {
                          await call('enterCafe', { classId: moveTo });
                          setMoveTo(null);
                        })
                      }
                    >
                      {cafeOf(moveTo)?.short}으로 바꾸기
                    </Button>
                  )}
                </div>
                {moveTo && moveTo !== profile.classId && <p className="mt-1.5 text-[11px] text-dim">반을 바꾸면 그 반 카페로 옮겨 가요.</p>}
              </div>
              <div className="mb-3 flex justify-between text-xs">
                <span className="text-dim">레벨업마다 포인트 3개</span>
                <span className={profile.freePoints ? 'text-accent' : 'text-dim'}>남은 포인트 {profile.freePoints}</span>
              </div>
              <ul className="space-y-3">
                {STATS.map((s: Stat) => (
                  <li key={s} className="flex items-center gap-3">
                    <Icon name={STAT_ICON[s]} size={18} className="text-muted" />
                    <div className="min-w-0 flex-1">
                      <div className="mb-1 flex items-baseline justify-between text-xs">
                        <span className="font-bold">{STAT_LABELS[s]}</span>
                        <span className="text-text tabular-nums">{totalStat(s, profile)}</span>
                      </div>
                      <Bar value={totalStat(s, profile)} max={maxStat} tone="cool" />
                      <div className="mt-1 text-[11px] text-dim">
                        {STAT_DESC[s]} · 작업 {statLevelFromMinutes(profile.statXp?.[s] ?? 0)} + 포인트 {profile.stats?.[s] ?? 0}
                      </div>
                    </div>
                    <Button size="sm" tone="ghost" disabled={busy || profile.freePoints < 1} onClick={() => run(() => call('allocateStat', { stat: s, points: 1 }))}>
                      +1
                    </Button>
                  </li>
                ))}
              </ul>
            </>
          ) : tab === 'desk' ? (
            <>
              <DeskPicker value={desk} onChange={setDesk} />
              <Button className="mt-4 w-full" icon="save" disabled={busy || !deskChanged} onClick={() => run(() => call('setDesk', desk))}>
                저장
              </Button>
            </>
          ) : (
            <>
              <AppearanceEditor value={look} onChange={setLook} />
              <Button className="mt-4 w-full" icon="save" disabled={busy || !lookChanged} onClick={() => run(() => call('updateAppearance', { appearance: look }))}>
                저장
              </Button>
            </>
          )}
          {error && <p className="mt-2 text-xs text-bad">{error}</p>}
        </div>
      </div>
      {/* 로그아웃: 진행 중인 작업은 저장하고 나간다 */}
      <div className="mt-4 flex justify-end border-t border-line pt-3">
        <button onClick={() => leaveAndSignOut()} className="text-xs text-dim outline-none hover:text-muted">
          로그아웃
        </button>
      </div>
    </Modal>
  );
}
