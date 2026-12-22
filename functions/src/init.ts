import { initializeApp } from 'firebase-admin/app';
import { setGlobalOptions } from 'firebase-functions/v2';

// 다른 함수 모듈보다 먼저 평가되어야 리전 설정이 적용된다 (index.ts에서 가장 먼저 import).
initializeApp();
// 비용 안전장치 1단: 함수마다 동시에 최대 2개, 최소 메모리, 짧은 실행 시간, 평소엔 0개(콜드 스타트)
setGlobalOptions({ region: 'asia-northeast3', maxInstances: 2, minInstances: 0, memory: '256MiB', timeoutSeconds: 30 });
