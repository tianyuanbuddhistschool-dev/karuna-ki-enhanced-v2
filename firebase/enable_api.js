// 啟用指定專案的 Google Cloud API（Firestore / Identity Toolkit 等）
// 用法: node enable_api.js <projectId> <serviceName> [serviceName...]
const { execSync } = require('child_process');

const FIREBASE_CLI = 'firebase';
const ACCOUNT = process.env.FB_ACCOUNT || 'tianyuanbuddhistschool@gmail.com';
const CLIENT_ID = '563584335869-fgrhgmd47bqnekij5i8b5pr03ho849e6.apps.googleusercontent.com';
const CLIENT_SECRET = 'j9iVZfS8kkCEFUPaAeJV0sAi';

function getRefreshToken() {
  const out = execSync(`${FIREBASE_CLI} login:list --json`, { encoding: 'utf8' });
  const d = JSON.parse(out);
  for (const acc of d.result || []) {
    if (acc.user && acc.user.email === ACCOUNT && acc.tokens && acc.tokens.refresh_token) {
      return acc.tokens.refresh_token;
    }
  }
  throw new Error(`找不到 ${ACCOUNT} refresh_token`);
}

async function getAccessToken(rt) {
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: CLIENT_ID, client_secret: CLIENT_SECRET,
      refresh_token: rt, grant_type: 'refresh_token',
    }),
  });
  const j = await res.json();
  if (!j.access_token) throw new Error('token 获取失败: ' + JSON.stringify(j).slice(0, 300));
  return j.access_token;
}

(async () => {
  const [projectId, ...services] = process.argv.slice(2);
  if (!projectId || !services.length) throw new Error('用法: node enable_api.js <projectId> <service...>');
  const at = await getAccessToken(getRefreshToken());

  for (const svc of services) {
    const url = `https://serviceusage.googleapis.com/v1/projects/${projectId}/services/${svc}:enable`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + at, 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    const t = await res.text();
    let state = '';
    try { state = JSON.parse(t).error ? JSON.parse(t).error.message : 'OK'; } catch { state = t.slice(0, 200); }
    console.log(`启用 ${svc} → HTTP ${res.status} ${res.ok ? 'OK' : state}`);

    // 查狀態
    const st = await fetch(url, { headers: { Authorization: 'Bearer ' + at } });
    const sj = await st.json();
    console.log(`   状态: ${sj.state || (sj.error ? sj.error.message : '?')}`);
  }
})().catch(e => { console.log('ERR:', e.message); process.exit(1); });
