// 기본 목록. 옵션 페이지에서 사용자가 더하거나 뺄 수 있다.
// 도메인 끝이 같으면 하위 도메인도 포함된다 (github.com → gist.github.com)

export const WORK = [
  'github.com', 'gitlab.com', 'bitbucket.org', 'stackoverflow.com', 'developer.mozilla.org',
  'notion.so', 'notion.site', 'figma.com', 'acmicpc.net', 'solved.ac', 'programmers.co.kr',
  'leetcode.com', 'codeforces.com', 'atcoder.jp', 'velog.io', 'docs.google.com', 'colab.research.google.com',
  'vercel.com', 'netlify.com', 'console.firebase.google.com', 'console.cloud.google.com', 'npmjs.com',
  'codesandbox.io', 'replit.com', 'stackblitz.com', 'chatgpt.com', 'claude.ai', 'gemini.google.com',
  'react.dev', 'nextjs.org', 'vitejs.dev', 'tailwindcss.com', 'w3schools.com', 'jira.atlassian.com',
  'linear.app', 'overleaf.com', 'swexpertacademy.com', 'localhost', '127.0.0.1',
];

export const PLAY = [
  'youtube.com', 'discord.com', 'twitch.tv', 'netflix.com', 'instagram.com', 'x.com', 'twitter.com',
  'facebook.com', 'tiktok.com', 'reddit.com', 'chzzk.naver.com', 'sooplive.co.kr', 'afreecatv.com',
  'comic.naver.com', 'webtoons.com', 'tving.com', 'wavve.com', 'coupangplay.com', 'laftel.net',
  'disneyplus.com', 'store.steampowered.com', 'steamcommunity.com', 'op.gg', 'fmkorea.com',
  'dcinside.com', 'inven.co.kr', 'ruliweb.com', 'theqoo.net', 'pann.nate.com', 'everytime.kr',
];

// 작업하면서 틀어 두는 건 딴짓으로 치지 않는다 (PLAY 보다 먼저 본다)
export const NEUTRAL = ['music.youtube.com', 'open.spotify.com', 'music.apple.com', 'melon.com', 'genie.co.kr', 'vibe.naver.com'];

const match = (host, list) => list.some((d) => host === d || host.endsWith('.' + d));

/** 주소 → 'work' | 'play' | 'other' */
export function classify(url, extra = { work: [], play: [] }) {
  let host;
  try {
    const u = new URL(url);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return 'other';
    host = u.hostname.replace(/^www\./, '');
  } catch {
    return 'other';
  }
  // 사용자가 직접 넣은 건 기본 목록보다 먼저
  if (match(host, extra.play)) return 'play';
  if (match(host, extra.work)) return 'work';
  if (match(host, NEUTRAL)) return 'other';
  if (match(host, PLAY)) return 'play';
  if (match(host, WORK) || host.startsWith('docs.')) return 'work';
  return 'other';
}
