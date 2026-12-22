import { useState } from 'react';
import { signOut } from 'firebase/auth';
import { auth } from '../firebase/client';
import { useClassBoard } from '../hooks/useClassBoard';
import { useAuthStore } from '../stores/auth';
import { Card } from './Card';
import { formatShort } from './format';
import { useLiveSeconds } from './StudyPanel';

export function ClassPanel() {
  const { uid, clazz, profile } = useAuthStore();
  const rows = useClassBoard(clazz?.id ?? null);
  const { pendingSec } = useLiveSeconds();
  const [copied, setCopied] = useState(false);

  if (!clazz) return null;

  const copy = async () => {
    await navigator.clipboard.writeText(clazz.inviteCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <Card className="w-64">
      <div className="flex items-start justify-between">
        <div>
          <div className="text-lg font-bold">{clazz.name}</div>
          <button onClick={copy} className="font-mono text-xs text-white/50 hover:text-white">
            초대코드 {clazz.inviteCode} {copied ? '✓ 복사됨' : '⧉'}
          </button>
        </div>
        <button onClick={() => signOut(auth)} className="text-xs text-white/40 hover:text-white/70">
          로그아웃
        </button>
      </div>

      <div className="mt-3 mb-1 text-xs text-white/50">오늘 공부 시간</div>
      <ol className="space-y-1">
        {rows.map((r, i) => {
          const me = r.uid === uid;
          const sec = r.todaySec + (me ? pendingSec : 0);
          return (
            <li key={r.uid} className={`flex items-center gap-2 rounded-lg px-2 py-1 text-sm ${me ? 'bg-violet-500/20' : ''}`}>
              <span className="w-4 text-white/40">{i + 1}</span>
              <span className={`h-1.5 w-1.5 rounded-full ${r.studying ? 'bg-emerald-400' : 'bg-white/20'}`} />
              <span className="flex-1 truncate">{me ? profile?.name : r.name}</span>
              <span className="tabular-nums text-white/70">{formatShort(sec)}</span>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}
