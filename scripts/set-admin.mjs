// 어드민 지정: 닉네임으로 찾아서 config/admins 의 uids 에 넣는다 (반 정하기 권한)
// 사용: node scripts/set-admin.mjs <닉네임> [projectId]
// 로그인: ~/.config/doit/firebase-token (scripts/connect-firebase.sh 가 저장)
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { getAccessToken } = require('firebase-tools/lib/auth');
const [name, PID = 'doit-ceef6'] = process.argv.slice(2);
if (!name) {
  console.error('사용: node scripts/set-admin.mjs <닉네임> [projectId]');
  process.exit(1);
}
const refresh = process.env.FIREBASE_TOKEN ?? readFileSync(`${process.env.HOME}/.config/doit/firebase-token`, 'utf8').trim();
const { access_token } = await getAccessToken(refresh, ['https://www.googleapis.com/auth/cloud-platform']);
const H = { Authorization: `Bearer ${access_token}`, 'x-goog-user-project': PID, 'Content-Type': 'application/json' };
const base = `https://firestore.googleapis.com/v1/projects/${PID}/databases/(default)/documents`;

const r = await (await fetch(`${base}/users?pageSize=1000&mask.fieldPaths=name`, { headers: H })).json();
const hits = (r.documents ?? []).filter((d) => d.fields?.name?.stringValue === name);
if (hits.length !== 1) {
  console.error(`'${name}' 계정이 ${hits.length}개예요. 정확히 하나여야 해요.`);
  process.exit(1);
}
const uid = hits[0].name.split('/').pop();
const cur = await (await fetch(`${base}/config/admins`, { headers: H })).json();
const uids = new Set((cur.fields?.uids?.arrayValue?.values ?? []).map((v) => v.stringValue));
uids.add(uid);
const w = await fetch(`${base}/config/admins`, {
  method: 'PATCH',
  headers: H,
  body: JSON.stringify({ fields: { uids: { arrayValue: { values: [...uids].map((u) => ({ stringValue: u })) } } } }),
});
console.log(w.ok ? `✓ '${name}' 을(를) 어드민으로 지정했어요 (어드민 ${uids.size}명)` : `실패: ${w.status} ${await w.text()}`);
