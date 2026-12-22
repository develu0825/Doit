import { useEffect } from 'react';
import { onAuthStateChanged, signInAnonymously } from 'firebase/auth';
import { auth, callPing, useEmulators } from '../firebase/client';
import { useAppStore } from '../stores/app';

const STATUS_COLOR = {
  unknown: 'bg-zinc-500',
  checking: 'bg-amber-400',
  ok: 'bg-emerald-400',
  error: 'bg-rose-500',
} as const;

/** M0 연결 점검 패널: 익명 로그인 → ping 함수 호출. */
export function DevHud() {
  const { uid, serverStatus, serverMessage, setUid, setServer } = useAppStore();

  useEffect(() => onAuthStateChanged(auth, (u) => setUid(u?.uid ?? null)), [setUid]);

  async function checkServer() {
    setServer('checking');
    try {
      if (!auth.currentUser) await signInAnonymously(auth);
      const { data } = await callPing();
      setServer('ok', `uid=${data.uid?.slice(0, 6)}… · level(150xp)=${data.sampleLevel}`);
    } catch (e) {
      setServer('error', e instanceof Error ? e.message : String(e));
    }
  }

  return (
    <div className="pointer-events-auto absolute left-4 top-4 w-72 rounded-xl bg-black/50 p-4 text-sm text-white backdrop-blur">
      <div className="mb-2 font-bold">Doit · M0</div>
      <div className="mb-1 text-white/70">모드: {useEmulators ? '에뮬레이터' : '실서버'}</div>
      <div className="mb-3 text-white/70">로그인: {uid ? uid.slice(0, 8) + '…' : '안 됨'}</div>
      <button
        onClick={checkServer}
        className="w-full rounded-lg bg-violet-500 px-3 py-2 font-semibold hover:bg-violet-400"
      >
        서버 연결 확인
      </button>
      <div className="mt-3 flex items-start gap-2">
        <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${STATUS_COLOR[serverStatus]}`} />
        <span className="break-all text-white/80">{serverMessage || serverStatus}</span>
      </div>
      <div className="mt-3 text-xs text-white/50">바닥을 클릭하면 캐릭터가 이동해요</div>
    </div>
  );
}
