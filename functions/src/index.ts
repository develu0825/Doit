import { initializeApp } from 'firebase-admin/app';
import { onCall } from 'firebase-functions/v2/https';
import { setGlobalOptions } from 'firebase-functions/v2';
import { levelFromXp } from '@doit/shared';

initializeApp();
setGlobalOptions({ region: 'asia-northeast3', maxInstances: 5 });

/** M0 연결 확인용. 로그인 여부와 shared 패키지 번들링을 같이 검증한다. */
export const ping = onCall((req) => {
  return {
    ok: true,
    uid: req.auth?.uid ?? null,
    serverTime: Date.now(),
    sampleLevel: levelFromXp(150).level,
  };
});
