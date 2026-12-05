// 用 tianyuanbuddhistschool@gmail.com 的 refresh_token 建立新 Firebase 專案
// （892 帳號只作小巴系統用途，靈氣系統另開專案）
const { execSync } = require('child_process');

const FIREBASE_CLI = 'firebase';
const ACCOUNT = 'tianyuanbuddhistschool@gmail.com';
const CLIENT_ID = '563584335869-fgrhgmd47bqnekij5i8b5pr03ho849e6.apps.googleusercontent.com';
const CLIENT_SECRET = 'j9iVZfS8kkCEFUPaAeJV0sAi';
const PROJECT_ID = process.argv[2];
const DISPLAY_NAME = process.argv[3] || PROJECT_ID;
const LOCATION = 'asia-east2';

function getRefreshToken() {
  const out = execSync(`${FIREBASE_CLI} login:list --json`, { encoding: 'utf8' });
  const d = JSON.parse(out);
  for (const acc of d.result || []) {
    const email = acc.user && acc.user.email;
    if (email === ACCOUNT && acc.tokens && acc.tokens.refresh_token) {
      return acc.tokens.refresh_token;
    }
  }
  throw new Error(`找不到 ${ACCOUNT} refresh_token`);
}

async function getAccessToken(refreshToken) {
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: CLIENT_ID,
      client_secret: CLIENT_SECRET,
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    }),
  });
  const j = await res.json();
  if (!j.access_token) throw new Error('token 获取失败: ' + JSON.stringify(j).slice(0, 300));
  return j.access_token;
}

(async () => {
  const rt = getRefreshToken();
  const at = await getAccessToken(rt);
  console.log('access_token OK (', ACCOUNT, ')');

  const url = 'https://firebase.googleapis.com/v1beta1/projects';
  const res = await fetch(url, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + at, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      projectId: PROJECT_ID,
      displayName: DISPLAY_NAME,
      location: LOCATION,
    }),
  });
  const text = await res.text();
  console.log('CREATE PROJECT → HTTP', res.status);
  if (!res.ok) {
    console.log(text.slice(0, 800));
    process.exit(1);
  }
  const p = JSON.parse(text);
  console.log('projectId =', p.projectId, '| number =', p.projectNumber, '| state =', p.state);
  process.exit(0);
})().catch(e => { console.log('ERR:', e.message); process.exit(1); });
