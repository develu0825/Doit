import { useState } from 'react';
import { leaveAndSignOut } from '../../hooks/usePresence';
import { useClassBoard } from '../../hooks/useClassBoard';
import { useLiveSeconds } from '../../hooks/useLiveSeconds';
import { useAuthStore } from '../../stores/auth';
import { formatShort } from '../format';
import { Icon } from '../Icon';

const RANK_COLOR = ['text-[#ffd36e]', 'text-[#d6d9e6]', 'text-[#e2a46c]'];

export function ClassPanel() {
  const { uid, clazz, profile } = useAuthStore();
  const rows = useClassBoard(clazz?.id ?? null);
  const { pendingSec } = useLiveSeconds();
  const [copied, setCopied] = useState(false);
  const [open, setOpen] = useState(() => window.innerWidth >= 900);
  const [all, setAll] = useState(false);
  if (!clazz) return null;

  const copy = async () => {
    await navigator.clipboard.writeText(clazz.inviteCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  const working = rows.filter((r) => r.studying).length;

  return (
    <div className="panel pointer-events-auto w-60 p-3">
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <div className="truncate font-bold">{clazz.name}</div>
          <button onClick={copy} className="flex items-center gap-1 text-[11px] text-dim hover:text-muted" title="초대코드 복사">
            초대코드 <span className="tracking-widest text-muted">{clazz.inviteCode}</span>
            <Icon name={copied ? 'check' : 'copy'} size={12} />
          </button>
        </div>
        <button onClick={() => setOpen((o) => !o)} className="text-dim hover:text-text" aria-label="접기">
          <Icon name={open ? 'chevronUp' : 'chevronDown'} size={16} />
        </button>
      </div>
      {open && (
        <>
          <div className="mt-3 mb-1.5 flex items-center justify-between text-[11px] text-dim">
            <span>오늘 작업 시간</span>
            <span className="flex items-center gap-1">
              <i className="inline-block h-1.5 w-1.5 rounded-full bg-ok" />
              {working}명 작업 중
            </span>
          </div>
          <ol className="space-y-0.5">
            {(all ? rows : rows.slice(0, 6)).map((r, i) => {
              const me = r.uid === uid;
              const sec = r.todaySec + (me ? pendingSec : 0);
              return (
                <li key={r.uid} className={`flex items-center gap-2 rounded-md px-2 py-1.5 text-xs ${me ? 'bg-accent/10' : ''}`}>
                  <span className={`w-4 text-center font-bold ${RANK_COLOR[i] ?? 'text-dim'}`}>{i + 1}</span>
                  <i className={`h-1.5 w-1.5 shrink-0 rounded-full ${r.studying ? 'bg-ok' : 'bg-white/15'}`} />
                  <span className="flex-1 truncate">{me ? profile?.name : r.name}</span>
                  <span className="text-muted tabular-nums">{formatShort(sec)}</span>
                </li>
              );
            })}
          </ol>
          {rows.length > 6 && (
            <button onClick={() => setAll((a) => !a)} className="mt-1 w-full rounded-md py-1 text-[11px] text-dim hover:bg-white/5 hover:text-muted">
              {all ? '접기' : `전체 보기 (${rows.length}명)`}
            </button>
          )}
          <button onClick={() => leaveAndSignOut()} className="mt-2 flex w-full items-center justify-end gap-1 text-[11px] text-dim hover:text-muted">
            <Icon name="logout" size={12} />
            로그아웃
          </button>
        </>
      )}
    </div>
  );
}
