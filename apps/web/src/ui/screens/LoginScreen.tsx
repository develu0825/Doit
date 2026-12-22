import { useState } from 'react';
import { GoogleAuthProvider, signInAnonymously, signInWithPopup } from 'firebase/auth';
import { auth, useEmulators } from '../../firebase/client';
import { errorMessage } from '../../firebase/api';
import { Button } from '../kit';
import { TitleBackdrop } from './TitleBackdrop';

export function LoginScreen() {
  const [error, setError] = useState<string | null>(null);
  const run = (fn: () => Promise<unknown>) => () => fn().catch((e) => setError(errorMessage(e)));

  return (
    <div className="relative flex h-full flex-col items-center justify-center overflow-hidden bg-[#120c1a] p-4">
      <TitleBackdrop />
      <div className="pop-in relative flex w-full max-w-xs flex-col items-center">
        <img src="/icon.svg" alt="" className="h-24 w-24 drop-shadow-[0_10px_24px_rgba(255,140,60,0.35)]" />
        <h1 className="mt-4 font-[family-name:var(--font-pixel-big)] text-4xl tracking-wide text-text">Doit</h1>
        <p className="mt-2 text-muted">우리의 마음을 태우는 작업 카페</p>
        <div className="panel mt-8 flex w-full flex-col gap-2 p-4">
          <Button onClick={run(() => signInWithPopup(auth, new GoogleAuthProvider()))}>Google로 시작하기</Button>
          {useEmulators && (
            <Button tone="ghost" onClick={run(() => signInAnonymously(auth))}>
              게스트로 시작 (개발용)
            </Button>
          )}
          {error && <p className="mt-1 text-xs text-bad">{error}</p>}
        </div>
      </div>
    </div>
  );
}
