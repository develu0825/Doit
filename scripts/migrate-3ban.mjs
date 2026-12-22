// 3반 id 를 예전 'cafe' 에서 다른 반과 같은 'cafe-2-3' 으로 옮긴다 (한 번만).
//  - users 의 classId 'cafe' → 'cafe-2-3'
//  - classes/cafe 의 멤버 → classes/cafe-2-3, 예전 문서는 지움
// 사용: node scripts/migrate-3ban.mjs [projectId]        ← 바뀔 내용만 보여 줌
//       node scripts/migrate-3ban.mjs [projectId] --yes  ← 실제로 옮김
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { getAccessToken } = require('firebase-tools/lib/auth');
const args = process.argv.slice(2);
const apply = args.includes('--yes');
const PID = args.find((a) => !a.startsWith('--')) ?? 'doit-ceef6';
const OLD = 'cafe';
const NEW = 'cafe-2-3';
const refresh = process.env.FIREBASE_TOKEN ?? readFileSync(`${process.env.HOME}/.config/doit/firebase-token`, 'utf8').trim();
const { access_token } = await getAccessToken(refresh, ['https://www.googleapis.com/auth/cloud-platform']);
const H = { Authorization: `Bearer ${access_token}`, 'x-goog-user-project': PID, 'Content-Type': 'application/json' };
const base = `https://firestore.googleapis.com/v1/projects/${PID}/databases/(default)/documents`;

const r = await (await fetch(`${base}/users?pageSize=1000&mask.fieldPaths=name&mask.fieldPaths=classId`, { headers: H })).json();
const users = (r.documents ?? []).filter((d) => d.fields?.classId?.stringValue === OLD);
const oldClass = await (await fetch(`${base}/classes/${OLD}`, { headers: H })).json();
const members = (oldClass.fields?.memberUids?.arrayValue?.values ?? []).map((v) => v.stringValue);
console.log(`classId '${OLD}' → '${NEW}' 로 옮길 사람 ${users.length}명:`, users.map((d) => d.fields.name?.stringValue).join(', ') || '(없음)');
console.log(`classes/${OLD} 멤버 ${members.length}명 → classes/${NEW}`);
if (!apply) {
  console.log('\n실제로 옮기려면 끝에 --yes 를 붙여 다시 실행하세요.');
  process.exit(0);
}
const newClass = await (await fetch(`${base}/classes/${NEW}`, { headers: H })).json();
const merged = [...new Set([...(newClass.fields?.memberUids?.arrayValue?.values ?? []).map((v) => v.stringValue), ...members])];
await fetch(`${base}/classes/${NEW}`, {
  method: 'PATCH',
  headers: H,
  body: JSON.stringify({ fields: { name: { stringValue: '2학년 3반' }, memberUids: { arrayValue: { values: merged.map((u) => ({ stringValue: u })) } } } }),
});
for (const d of users) await fetch(`https://firestore.googleapis.com/v1/${d.name}?updateMask.fieldPaths=classId`, { method: 'PATCH', headers: H, body: JSON.stringify({ fields: { classId: { stringValue: NEW } } }) });
if (oldClass.name) await fetch(`${base}/classes/${OLD}`, { method: 'DELETE', headers: H });
console.log(`✓ ${users.length}명 옮김, classes/${NEW} 멤버 ${merged.length}명, classes/${OLD} 지움`);
