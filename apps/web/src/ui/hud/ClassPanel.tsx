import { useState } from 'react';
import { signOut } from 'firebase/auth';
import { auth } from '../../firebase/client';
import { useClassBoard } from '../../hooks/useClassBoard';
import { useLiveSeconds } from '../../hooks/useLiveSeconds';
import { useAuthStore } from '../../stores/auth';
import { formatShort } from '../format';
import { Window } from '../rpg';

const MEDAL = ['🥇', '🥈', '🥉'];

export function ClassPanel() {
  const { uid, clazz, profile } = useAuthStore();
  const rows = useClassBoard(clazz?.id ?? null);
  const { pendingSec } = useLiveSeconds();
  const [copied, setCopied] = useState(false);
  const [open, setOpen] = useState(true);

  if (!clazz) return null;

  const copy = async () => {
    await navigator.clipboard.writeText(clazz.inviteCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <Window className="w-60 p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate font-bold text-gold">🏰 {clazz.name}</div>
          <button onClick={copy} className="text-[10px] text-cream/50 hover:text-cream">
            초대코드 <b className="tracking-widest text-cream/80">{clazz.inviteCode}</b> {copied ? '✓' : '⧉'}
          </button>
        </div>
        <button onClick={() => setOpen((o) => !o)} className="text-xs text-cream/50 hover:text-cream">
          {open ? '▲' : '▼'}
        </button>
      </div>
      {open && (
        <>
          <div className="mt-2 mb-1 text-[10px] text-cream/50">⚔ 오늘의 랭킹</div>
          <ol className="space-y-0.5">
            {rows.map((r, i) => {
              const me = r.uid === uid;
              const sec = r.todaySec + (me ? pendingSec : 0);
              return (
                <li key={r.uid} className={`flex items-center gap-1.5 px-1.5 py-1 text-xs ${me ? 'bg-gold/15 outline outline-1 outline-gold/40' : ''}`}>
                  <span className="w-5 text-center">{MEDAL[i] ?? <span className="text-cream/40">{i + 1}</span>}</span>
                  <span className={`h-1.5 w-1.5 shrink-0 ${r.studying ? 'bg-emerald-400 shadow-[0_0_6px_#34d399]' : 'bg-cream/20'}`} />
                  <span className="flex-1 truncate">{me ? profile?.name : r.name}</span>
                  <span className="text-cream/70 tabular-nums">{formatShort(sec)}</span>
                </li>
              );
            })}
          </ol>
          <button onClick={() => signOut(auth)} className="mt-2 w-full text-right text-[10px] text-cream/30 hover:text-cream/60">
            로그아웃
          </button>
        </>
      )}
    </Window>
  );
}
