import { logger } from 'firebase-functions/v2';
import { onMessagePublished } from 'firebase-functions/v2/pubsub';

/** 예산 알림이 들어오는 Pub/Sub 주제 (scripts/cost-guard.mjs 가 예산에 연결한다) */
export const BILLING_TOPIC = 'billing-alerts';

/**
 * 비용 안전장치 3단: 이번 달 비용이 예산을 넘으면 프로젝트의 결제 연결을 끊는다.
 * 끊기면 서버 함수가 멈추고 더 이상 돈이 나가지 않는다 (다시 켜려면 콘솔에서 결제 계정 연결).
 * 함수 서비스 계정에 '프로젝트 결제 관리자' 권한이 있어야 한다 (cost-guard 스크립트가 준다).
 */
export const billingGuard = onMessagePublished({ topic: BILLING_TOPIC, maxInstances: 1, timeoutSeconds: 60 }, async (ev) => {
  const n = ev.data.message.json as { costAmount?: number; budgetAmount?: number; budgetDisplayName?: string };
  logger.info('budget notice', n);
  if (typeof n.costAmount !== 'number' || typeof n.budgetAmount !== 'number' || n.costAmount < n.budgetAmount) return;

  const project = process.env.GCLOUD_PROJECT ?? process.env.GOOGLE_CLOUD_PROJECT;
  const tok = (await (
    await fetch('http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token', {
      headers: { 'Metadata-Flavor': 'Google' },
    })
  ).json()) as { access_token: string };
  const url = `https://cloudbilling.googleapis.com/v1/projects/${project}/billingInfo`;
  const H = { Authorization: `Bearer ${tok.access_token}`, 'Content-Type': 'application/json' };
  const info = (await (await fetch(url, { headers: H })).json()) as { billingEnabled?: boolean };
  if (!info.billingEnabled) return logger.info('billing already disabled');
  const r = await fetch(url, { method: 'PUT', headers: H, body: JSON.stringify({ billingAccountName: '' }) });
  logger.warn(`budget exceeded (${n.costAmount} >= ${n.budgetAmount}): disable billing → ${r.status}`, await r.text());
});
