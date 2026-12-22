// 새 프로젝트에 Firestore(서울)·Realtime Database(싱가포르)를 만든다. 이미 있으면 건너뜀.
// CLI 는 API 가 꺼져 있거나 기본 실시간 DB 를 못 만드는 경우가 있어서 관리 API 를 직접 쓴다.
// 사용: node scripts/firebase-resources.mjs <projectId>
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { getAccessToken } = require('firebase-tools/lib/auth');
const PID = process.argv[2];
if (!PID) {
  console.error('사용: node scripts/firebase-resources.mjs <projectId>');
  process.exit(1);
}
const refresh = process.env.FIREBASE_TOKEN ?? readFileSync(`${process.env.HOME}/.config/doit/firebase-token`, 'utf8').trim();
const { access_token } = await getAccessToken(refresh, ['https://www.googleapis.com/auth/cloud-platform']);
const H = { Authorization: `Bearer ${access_token}`, 'Content-Type': 'application/json', 'x-goog-user-project': PID };
const call = async (url, init = {}) => {
  const r = await fetch(url, { ...init, headers: H });
  return { ok: r.ok, status: r.status, body: await r.json().catch(() => ({})) };
};

// 1) 필요한 API 켜기
const services = ['firestore.googleapis.com', 'firebasedatabase.googleapis.com', 'cloudbilling.googleapis.com', 'billingbudgets.googleapis.com', 'pubsub.googleapis.com', 'cloudresourcemanager.googleapis.com'];
const en = await call(`https://serviceusage.googleapis.com/v1/projects/${PID}/services:batchEnable`, { method: 'POST', body: JSON.stringify({ serviceIds: services }) });
console.log(en.ok ? '✓ API 켜기 요청' : `API 켜기 실패: ${en.status} ${JSON.stringify(en.body.error?.message)}`);
await new Promise((s) => setTimeout(s, 30_000)); // 켜진 게 퍼지는 데 시간이 걸린다

const { body: proj } = await call(`https://cloudresourcemanager.googleapis.com/v1/projects/${PID}`);

// 2) Firestore (default) - 서울
const fs = await call(`https://firestore.googleapis.com/v1/projects/${PID}/databases/(default)`);
if (fs.ok) console.log('✓ Firestore: 이미 있음');
else {
  const c = await call(`https://firestore.googleapis.com/v1/projects/${PID}/databases?databaseId=(default)`, {
    method: 'POST',
    body: JSON.stringify({ locationId: 'asia-northeast3', type: 'FIRESTORE_NATIVE' }),
  });
  console.log(c.ok ? '✓ Firestore: 서울에 만듦' : `Firestore 실패: ${c.status} ${JSON.stringify(c.body.error?.message)}`);
}

// 3) Realtime Database 기본 인스턴스 - 싱가포르 (실시간 DB 가 고를 수 있는 가장 가까운 지역)
const inst = `${PID}-default-rtdb`;
const loc = 'asia-southeast1';
const rt = await call(`https://firebasedatabase.googleapis.com/v1beta/projects/${proj.projectNumber}/locations/${loc}/instances/${inst}`);
if (rt.ok) console.log('✓ Realtime Database: 이미 있음');
else {
  const c = await call(`https://firebasedatabase.googleapis.com/v1beta/projects/${proj.projectNumber}/locations/${loc}/instances?databaseId=${inst}`, {
    method: 'POST',
    body: JSON.stringify({ type: 'DEFAULT_DATABASE' }),
  });
  console.log(c.ok ? '✓ Realtime Database: 싱가포르에 만듦' : `Realtime Database 실패: ${c.status} ${JSON.stringify(c.body.error?.message)}`);
}
