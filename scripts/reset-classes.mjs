// 모든 사람의 반을 비운다 (어드민은 빼고). 비워진 사람은 광장에서 기다리고, 어드민이 인원 탭에서 반을 정해 준다.
// 사용: node scripts/reset-classes.mjs [projectId]       ← 먼저 무엇이 바뀌는지만 보여 준다
//       node scripts/reset-classes.mjs [projectId] --yes ← 실제로 비운다
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { getAccessToken } = require('firebase-tools/lib/auth');
const args = process.argv.slice(2);
const apply = args.includes('--yes');
const PID = args.find((a) => !a.startsWith('--')) ?? 'doit-ceef6';
const refresh = process.env.FIREBASE_TOKEN ?? readFileSync(`${process.env.HOME}/.config/doit/firebase-token`, 'utf8').trim();
const { access_token } = await getAccessToken(refresh, ['https://www.googleapis.com/auth/cloud-platform']);
const H = { Authorization: `Bearer ${access_token}`, 'x-goog-user-project': PID, 'Content-Type': 'application/json' };
const base = `https://firestore.googleapis.com/v1/projects/${PID}/databases/(default)/documents`;

const admins = new Set(((await (await fetch(`${base}/config/admins`, { headers: H })).json()).fields?.uids?.arrayValue?.values ?? []).map((v) => v.stringValue));
if (!admins.size) {
  console.error('어드민이 아직 없어요. 먼저 node scripts/set-admin.mjs <내 닉네임> 을 실행하세요.');
  process.exit(1);
}
const r = await (await fetch(`${base}/users?pageSize=1000&mask.fieldPaths=name&mask.fieldPaths=classId`, { headers: H })).json();
const targets = (r.documents ?? []).filter((d) => !admins.has(d.name.split('/').pop()) && d.fields?.classId?.stringValue);
console.log(`반을 비울 사람 ${targets.length}명 (어드민 ${admins.size}명은 그대로):`);
for (const d of targets) console.log(' ', d.fields.name?.stringValue, '←', d.fields.classId.stringValue);
if (!apply) {
  console.log('\n실제로 비우려면 끝에 --yes 를 붙여 다시 실행하세요.');
  process.exit(0);
}
// 반 문서의 멤버 목록도 어드민만 남긴다
for (const cls of new Set(targets.map((d) => d.fields.classId.stringValue))) {
  const keep = (((await (await fetch(`${base}/classes/${cls}`, { headers: H })).json()).fields?.memberUids?.arrayValue?.values) ?? []).map((v) => v.stringValue).filter((u) => admins.has(u));
  await fetch(`${base}/classes/${cls}?updateMask.fieldPaths=memberUids`, { method: 'PATCH', headers: H, body: JSON.stringify({ fields: { memberUids: { arrayValue: { values: keep.map((u) => ({ stringValue: u })) } } } }) });
}
for (const d of targets)
  await fetch(`https://firestore.googleapis.com/v1/${d.name}?updateMask.fieldPaths=classId`, { method: 'PATCH', headers: H, body: JSON.stringify({ fields: { classId: { nullValue: null } } }) });
console.log(`✓ ${targets.length}명의 반을 비웠어요. 이제 인원 탭에서 반을 정해 주세요.`);
