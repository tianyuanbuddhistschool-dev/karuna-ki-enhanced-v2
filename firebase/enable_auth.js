// 用 Firebase CLI 的 refresh_token 换取 Google access token，
// 再调用 Identity Toolkit REST API 启用匿名登录 + 邮箱链接登录
const { execSync } = require('child_process');
const fs = require('fs');

const PROJECT_ID = 'karuna-ki-enhanced';

function getRefreshToken() {
  const out = execSync('firebase login:list --json', { encoding: 'utf8' });
  const d = JSON.parse(out);
  const list = d.result || [];
  for (const acc of list) {
    const email = acc.user && acc.user.email;
    if (email === 'chunkin892@gmail.com' && acc.tokens && acc.tokens.refresh_token) {
      return acc.tokens.refresh_token;
    }
  }
  throw new Error('找不到 chunkin892 refresh_token');
}

async function getAccessToken(refreshToken) {
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: '563584335869-fgrhgmd47bqnekij5i8b5pr03ho849e6.apps.googleusercontent.com',
      client_secret: 'X4Z3ca8xfWDb1Voo-F9a7ZxJ',
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    }),
  });
  const j = await res.json();
  if (!j.access_token) throw new Error('token 获取失败: ' + JSON.stringify(j).slice(0, 200));
  return j.access_token;
}

async function setProvider(accessToken, providerId, body) {
  const url = `https://identitytoolkit.googleapis.com/admin/v2/projects/${PROJECT_ID}/config`;
  const res = await fetch(url, {
    method: 'PATCH',
    headers: {
      Authorization: 'Bearer ' + accessToken,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  console.log(providerId, '→ HTTP', res.status, res.ok ? 'OK' : text.slice(0, 300));
  return res.ok;
}

(async () => {
  const rt = getRefreshToken();
  const at = await getAccessToken(rt);
  console.log('access_token 获取成功');

  // 先读现行 config
  const cur = await fetch(`https://identitytoolkit.googleapis.com/admin/v2/projects/${PROJECT_ID}/config`, {
    headers: { Authorization: 'Bearer ' + at },
  });
  const cfg = await cur.json();
  console.log('现行 signInProviders:', JSON.stringify((cfg.signInProviders || {}).map(p => p.providerId)));

  // 启用匿名登录
  const anon = await setProvider(at, 'anonymous', {
    signIn: {
      provider: [
        { providerId: 'password', enabled: true },
        { providerId: 'anonymous', enabled: true },
      ],
    },
  });

  // 再读确认
  const after = await fetch(`https://identitytoolkit.googleapis.com/admin/v2/projects/${PROJECT_ID}/config`, {
    headers: { Authorization: 'Bearer ' + at },
  });
  const cfg2 = await after.json();
  console.log('更新后 signInProviders:', JSON.stringify((cfg2.signInProviders || []).map(p => p.providerId + ':' + p.enabled)));
  process.exit(anon ? 0 : 2);
})().catch(e => { console.log('ERR:', e.message); process.exit(1); });
