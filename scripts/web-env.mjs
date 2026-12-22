// 실제 Firebase 프로젝트의 웹 설정을 받아 apps/web/.env.production.local 로 쓴다.
// 웹 설정(apiKey 등)은 공개돼도 되는 값이지만, 파일은 .gitignore 로 저장소에 안 올라간다.
// 사용: node scripts/web-env.mjs <projectId>   (FIREBASE_TOKEN 또는 firebase login 필요)
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const projectId = process.argv[2];
if (!projectId) {
  console.error('사용: node scripts/web-env.mjs <projectId>');
  process.exit(1);
}
const fb = (...args) => JSON.parse(execFileSync('npx', ['firebase', ...args, '--project', projectId, '--json'], { encoding: 'utf8' }));

const apps = fb('apps:list', 'WEB').result ?? [];
if (!apps.length) {
  console.error('웹 앱이 없어요. scripts/setup-firebase.sh 를 먼저 실행하세요.');
  process.exit(1);
}
const r = fb('apps:sdkconfig', 'WEB', apps[0].appId).result;
// CLI 버전에 따라 sdkConfig 객체로 오거나 파일 내용(문자열)로 온다
const cfg = r.sdkConfig ?? JSON.parse(String(r.fileContents).replace(/^[^{]*/, '').replace(/[^}]*$/, ''));
const env = {
  VITE_FB_API_KEY: cfg.apiKey,
  VITE_FB_AUTH_DOMAIN: cfg.authDomain,
  VITE_FB_PROJECT_ID: cfg.projectId,
  VITE_FB_DATABASE_URL: cfg.databaseURL ?? `https://${projectId}-default-rtdb.asia-southeast1.firebasedatabase.app`,
  VITE_FB_APP_ID: cfg.appId,
  VITE_USE_EMULATORS: 'false',
};
const out = fileURLToPath(new URL('../apps/web/.env.production.local', import.meta.url));
writeFileSync(out, Object.entries(env).map(([k, v]) => `${k}=${v}`).join('\n') + '\n');
console.log(`웹 설정 저장: apps/web/.env.production.local (${cfg.projectId})`);
