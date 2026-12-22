// 비용 안전장치 2·3단을 설정한다 (여러 번 실행해도 안전).
//  2단: 결제 계정에 예산(기본 1,000원) + 50/90/100% 메일 알림
//  3단: 예산 알림을 Pub/Sub(billing-alerts)로 billingGuard 함수에 보내고,
//       그 함수가 결제 연결을 끊을 수 있게 '프로젝트 결제 관리자' 권한을 준다
// 사용: node scripts/cost-guard.mjs <projectId> [예산(원)]
// 로그인: ~/.config/doit/firebase-token (scripts/connect-firebase.sh 가 저장)
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { getAccessToken } = require('firebase-tools/lib/auth');

const PID = process.argv[2];
const AMOUNT = String(Number(process.argv[3] ?? 1000));
if (!PID) {
  console.error('사용: node scripts/cost-guard.mjs <projectId> [예산(원)]');
  process.exit(1);
}
const NAME = 'Doit 안전 예산';
const TOPIC = `projects/${PID}/topics/billing-alerts`;

const refresh = process.env.FIREBASE_TOKEN ?? readFileSync(`${process.env.HOME}/.config/doit/firebase-token`, 'utf8').trim();
const { access_token } = await getAccessToken(refresh, ['https://www.googleapis.com/auth/cloud-platform']);
const H = { Authorization: `Bearer ${access_token}`, 'Content-Type': 'application/json', 'x-goog-user-project': PID };
async function api(url, init = {}) {
  const r = await fetch(url, { ...init, headers: H });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${init.method ?? 'GET'} ${url} → ${r.status} ${JSON.stringify(j.error?.message ?? j)}`);
  return j;
}

const info = await api(`https://cloudbilling.googleapis.com/v1/projects/${PID}/billingInfo`);
if (!info.billingEnabled) {
  console.log('결제가 연결돼 있지 않아요 (이미 차단됐거나 Spark 요금제). 할 일 없음.');
  process.exit(0);
}
const account = info.billingAccountName; // billingAccounts/XXXX
const { currencyCode } = await api(`https://cloudbilling.googleapis.com/v1/${account}`);
const { projectNumber } = await api(`https://cloudresourcemanager.googleapis.com/v1/projects/${PID}`);

// 3단 권한: 함수 기본 서비스 계정 → 프로젝트 결제 관리자
const sa = `serviceAccount:${projectNumber}-compute@developer.gserviceaccount.com`;
const role = 'roles/billing.projectManager';
const policy = await api(`https://cloudresourcemanager.googleapis.com/v1/projects/${PID}:getIamPolicy`, { method: 'POST', body: '{}' });
let binding = policy.bindings.find((b) => b.role === role);
if (binding?.members.includes(sa)) console.log('✓ 차단 함수 권한: 이미 있음');
else {
  if (binding) binding.members.push(sa);
  else policy.bindings.push((binding = { role, members: [sa] }));
  await api(`https://cloudresourcemanager.googleapis.com/v1/projects/${PID}:setIamPolicy`, { method: 'POST', body: JSON.stringify({ policy }) });
  console.log('✓ 차단 함수 권한: 프로젝트 결제 관리자 부여');
}

// 2단 예산 (+3단 Pub/Sub 연결)
const budget = {
  displayName: NAME,
  budgetFilter: { projects: [`projects/${projectNumber}`] },
  amount: { specifiedAmount: { currencyCode, units: AMOUNT } },
  thresholdRules: [{ thresholdPercent: 0.5 }, { thresholdPercent: 0.9 }, { thresholdPercent: 1.0 }],
  notificationsRule: { pubsubTopic: TOPIC, schemaVersion: '1.0' },
};
const base = `https://billingbudgets.googleapis.com/v1/${account}/budgets`;
const list = await api(base);
const existing = (list.budgets ?? []).find((b) => b.displayName === NAME);
if (existing) {
  await api(`https://billingbudgets.googleapis.com/v1/${existing.name}?updateMask=amount,thresholdRules,notificationsRule,budgetFilter`, {
    method: 'PATCH',
    body: JSON.stringify(budget),
  });
  console.log(`✓ 예산: ${AMOUNT} ${currencyCode} 로 갱신`);
} else {
  await api(base, { method: 'POST', body: JSON.stringify(budget) });
  console.log(`✓ 예산: ${AMOUNT} ${currencyCode} 생성 (50/90/100% 메일 알림)`);
}
console.log(`✓ 예산 초과 → ${TOPIC} → billingGuard → 결제 연결 해제`);
