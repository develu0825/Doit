import { initializeApp } from 'firebase-admin/app';
import { setGlobalOptions } from 'firebase-functions/v2';

// 다른 함수 모듈보다 먼저 평가되어야 리전 설정이 적용된다 (index.ts에서 가장 먼저 import).
initializeApp();
setGlobalOptions({ region: 'asia-northeast3', maxInstances: 5 });
