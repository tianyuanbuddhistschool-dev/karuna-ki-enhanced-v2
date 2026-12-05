/* Karuna Ki — 帳號與跨裝置進度同步 API（Cloudflare Worker + D1）
 *
 * 端點
 *   POST /api/register   { email, password, name }
 *   POST /api/login      { email, password }
 *   POST /api/logout
 *   GET  /api/me
 *   POST /api/password   { oldPassword, newPassword }
 *   GET  /api/progress
 *   PUT  /api/progress   { manual, page, seg, lang, speed, mode }
 *   GET  /api/bookmarks            → 書籤清單（煥新版新增）
 *   PUT  /api/bookmarks   { bookmarks: [...] } 或單個 { key, manual, id, page, text, ts }
 *   DELETE /api/bookmarks { keys: [...] } 或 { key }
 *   GET  /api/study                → 增強層學習進度（煥新版新增）
 *   PUT  /api/study      { study: {...} }
 *   POST /api/google     { credential }        // Google ID token
 *   GET  /api/health
 */

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET,POST,PUT,OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type,Authorization',
  'Access-Control-Max-Age': '86400',
};

const SESSION_DAYS = 60;
// Workers 免費層每個請求 CPU 上限 10ms，PBKDF2 迭代次數必須壓低。
// 10,000 次 SHA-256 在 Workers native 實作約 3-5ms，實測可用。
const PBKDF2_ITER = 10000;

/* ---------- 小工具 ---------- */

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...CORS },
  });
}

function fail(msg, status = 400, extra) {
  return json({ ok: false, error: msg, ...(extra || {}) }, status);
}

function hex(buf) {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function unhex(s) {
  const out = new Uint8Array(s.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(s.substr(i * 2, 2), 16);
  return out;
}

function randHex(bytes) {
  return hex(crypto.getRandomValues(new Uint8Array(bytes)));
}

function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

async function pbkdf2(password, saltHex) {
  const salt = saltHex ? unhex(saltHex) : crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: PBKDF2_ITER, hash: 'SHA-256' },
    key,
    256
  );
  return { hash: hex(bits), salt: hex(salt) };
}

function validEmail(e) {
  return typeof e === 'string' && e.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e.trim());
}

function normEmail(e) {
  return String(e || '').trim().toLowerCase();
}

async function readJson(req) {
  try {
    return await req.json();
  } catch (e) {
    return {};
  }
}

/* ---------- 認證 ---------- */

async function currentUser(req, env) {
  const h = req.headers.get('Authorization') || '';
  const m = /^Bearer\s+(.+)$/i.exec(h);
  if (!m) return null;
  const token = m[1].trim();
  if (!token) return null;
  const now = Date.now();
  const row = await env.DB.prepare(
    `SELECT u.id, u.email, u.name, u.role, u.provider, s.expires_at
       FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token = ?1`
  )
    .bind(token)
    .first();
  if (!row) return null;
  if (row.expires_at < now) {
    await env.DB.prepare('DELETE FROM sessions WHERE token = ?1').bind(token).run();
    return null;
  }
  return { ...row, token };
}

async function makeSession(env, userId, device) {
  const token = randHex(32);
  const now = Date.now();
  await env.DB.prepare(
    'INSERT INTO sessions (token, user_id, device, created_at, expires_at) VALUES (?1, ?2, ?3, ?4, ?5)'
  )
    .bind(token, userId, String(device || '').slice(0, 120), now, now + SESSION_DAYS * 86400000)
    .run();
  return token;
}

/* ---------- Google ID token 驗證 ---------- */

async function verifyGoogle(credential, clientId) {
  if (!credential) throw new Error('缺少 Google 憑證');
  const res = await fetch(
    'https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(credential),
    { headers: { Accept: 'application/json' } }
  );
  if (!res.ok) throw new Error('Google 憑證驗證失敗');
  const info = await res.json();
  if (clientId && info.aud !== clientId) throw new Error('Google 憑證受眾不符');
  if (!info.email) throw new Error('Google 未提供電郵');
  if (info.email_verified === 'false' || info.email_verified === false) throw new Error('Google 電郵未驗證');
  return { email: normEmail(info.email), name: info.name || '', sub: info.sub };
}

/* ---------- 路由 ---------- */

async function handleRegister(req, env) {
  const b = await readJson(req);
  const email = normEmail(b.email);
  const password = String(b.password || '');
  const name = String(b.name || '').trim().slice(0, 60);

  if (!validEmail(email)) return fail('電郵格式不正確');
  if (password.length < 8) return fail('密碼最少 8 位');
  if (password.length > 200) return fail('密碼太長');

  const exists = await env.DB.prepare('SELECT id FROM users WHERE email = ?1').bind(email).first();
  if (exists) return fail('呢個電郵已經註冊咗，請直接登入', 409);

  const { hash, salt } = await pbkdf2(password);
  const id = 'u_' + randHex(8);
  const now = Date.now();
  const owners = String(env.OWNER_EMAILS || '')
    .split(',')
    .map((s) => normEmail(s))
    .filter(Boolean);
  const role = owners.includes(email) ? 'owner' : 'user';

  await env.DB.prepare(
    'INSERT INTO users (id,email,name,pass_hash,salt,provider,role,created_at,updated_at) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9)'
  )
    .bind(id, email, name, hash, salt, 'email', role, now, now)
    .run();

  const token = await makeSession(env, id, b.device);
  return json({ ok: true, token, user: { id, email, name, role, provider: 'email' } });
}

async function handleLogin(req, env) {
  const b = await readJson(req);
  const email = normEmail(b.email);
  const password = String(b.password || '');
  if (!validEmail(email) || !password) return fail('請輸入電郵同密碼');

  const u = await env.DB.prepare('SELECT * FROM users WHERE email = ?1').bind(email).first();
  if (!u || !u.pass_hash) {
    return fail('電郵或密碼不正確', 401);
  }
  const { hash } = await pbkdf2(password, u.salt);
  if (!safeEqual(hash, u.pass_hash)) {
    return fail('電郵或密碼不正確', 401);
  }

  const token = await makeSession(env, u.id, b.device);
  return json({ ok: true, token, user: { id: u.id, email: u.email, name: u.name, role: u.role, provider: u.provider } });
}

async function handleGoogle(req, env) {
  const b = await readJson(req);
  if (!env.GOOGLE_CLIENT_ID) return fail('Google 登入暫未啟用', 503);
  let info;
  try {
    info = await verifyGoogle(b.credential, env.GOOGLE_CLIENT_ID);
  } catch (e) {
    return fail(e.message || 'Google 登入失敗', 401);
  }

  let u = await env.DB.prepare('SELECT * FROM users WHERE email = ?1').bind(info.email).first();
  const now = Date.now();

  if (!u) {
    const owners = String(env.OWNER_EMAILS || '')
      .split(',')
      .map((s) => normEmail(s))
      .filter(Boolean);
    const anyOwner = await env.DB.prepare("SELECT id FROM users WHERE role = 'owner' LIMIT 1").first();
    const role = owners.includes(info.email) || !anyOwner ? 'owner' : 'user';
    const id = 'u_' + randHex(8);
    await env.DB.prepare(
      'INSERT INTO users (id,email,name,pass_hash,salt,provider,role,created_at,updated_at) VALUES (?1,?2,?3,NULL,NULL,?4,?5,?6,?7)'
    )
      .bind(id, info.email, info.name, 'google', role, now, now)
      .run();
    u = { id, email: info.email, name: info.name, role, provider: 'google' };
  }

  const token = await makeSession(env, u.id, b.device);
  return json({ ok: true, token, user: { id: u.id, email: u.email, name: u.name, role: u.role, provider: u.provider } });
}

async function handlePassword(req, env) {
  const me = await currentUser(req, env);
  if (!me) return fail('請先登入', 401);
  const b = await readJson(req);
  const oldPw = String(b.oldPassword || '');
  const newPw = String(b.newPassword || '');
  if (newPw.length < 8) return fail('新密碼最少 8 位');

  const u = await env.DB.prepare('SELECT * FROM users WHERE id = ?1').bind(me.id).first();
  if (!u) return fail('帳號不存在', 404);

  if (u.pass_hash) {
    if (!oldPw) return fail('請輸入舊密碼');
    const { hash } = await pbkdf2(oldPw, u.salt);
    if (!safeEqual(hash, u.pass_hash)) return fail('舊密碼不正確', 401);
  }

  const { hash, salt } = await pbkdf2(newPw);
  await env.DB.prepare('UPDATE users SET pass_hash = ?1, salt = ?2, provider = ?3, updated_at = ?4 WHERE id = ?5')
    .bind(hash, salt, u.provider === 'google' && !u.pass_hash ? 'both' : u.provider, Date.now(), me.id)
    .run();
  return json({ ok: true });
}

async function handleMe(req, env) {
  const me = await currentUser(req, env);
  if (!me) return fail('請先登入', 401);
  const rows = await env.DB.prepare('SELECT manual,page,seg,lang,speed,mode,updated_at FROM progress WHERE user_id = ?1')
    .bind(me.id)
    .all();
  return json({
    ok: true,
    user: { id: me.id, email: me.email, name: me.name, role: me.role, provider: me.provider },
    progress: rows.results || [],
  });
}

async function handleGetProgress(req, env) {
  const me = await currentUser(req, env);
  if (!me) return fail('請先登入', 401);
  const rows = await env.DB.prepare('SELECT manual,page,seg,lang,speed,mode,updated_at FROM progress WHERE user_id = ?1')
    .bind(me.id)
    .all();
  return json({ ok: true, progress: rows.results || [] });
}

async function handlePutProgress(req, env) {
  const me = await currentUser(req, env);
  if (!me) return fail('請先登入', 401);
  const b = await readJson(req);
  const manual = String(b.manual || '').trim();
  if (!manual || manual.length > 32) return fail('缺少手冊標識');
  const page = Math.max(1, Math.min(9999, parseInt(b.page, 10) || 1));
  const seg = Math.max(0, Math.min(99999, parseInt(b.seg, 10) || 0));
  const lang = ['yue', 'zho', 'eng', 'vie'].includes(b.lang) ? b.lang : null;
  const speed = Number.isFinite(b.speed) ? Math.max(0.5, Math.min(2, b.speed)) : null;
  const mode = ['both', 'orig', 'plain'].includes(b.mode) ? b.mode : null;
  const now = Date.now();

  await env.DB.prepare(
    `INSERT INTO progress (user_id,manual,page,seg,lang,speed,mode,updated_at) VALUES (?1,?2,?3,?4,?5,?6,?7,?8)
       ON CONFLICT(user_id,manual) DO UPDATE SET
         page=excluded.page, seg=excluded.seg,
         lang=COALESCE(excluded.lang, progress.lang),
         speed=COALESCE(excluded.speed, progress.speed),
         mode=COALESCE(excluded.mode, progress.mode),
         updated_at=excluded.updated_at`
  )
    .bind(me.id, manual, page, seg, lang, speed, mode, now)
    .run();

  return json({ ok: true, updated_at: now });
}

async function handleLogout(req, env) {
  const me = await currentUser(req, env);
  if (me) await env.DB.prepare('DELETE FROM sessions WHERE token = ?1').bind(me.token).run();
  return json({ ok: true });
}

/* ---------- 書籤（2026-12-05 煥新版新增）---------- */

/* 書籤欄位驗證：
 *  bkey  最長 160 字元（前端 key 格式：manual|id|page）
 *  item_id 最長 120
 *  page  1-999
 *  text  最長 500
 *  ts    數值
 * manual 必須是 'aimee' 或 'vincent'
 */
function normManual(m) {
  const s = String(m || '').trim();
  return s === 'aimee' || s === 'vincent' ? s : null;
}

function validBookmarkInput(b) {
  if (!b || typeof b !== 'object') return '資料格式不正確';
  const bkey = String(b.key || '');
  if (!bkey || bkey.length > 160) return '書籤識別碼不正確';
  if (!normManual(b.manual)) return '手冊標識不正確';
  const itemId = String(b.id || '');
  if (itemId.length > 120) return '書籤項目標識太長';
  const page = parseInt(b.page, 10);
  if (!(page >= 1 && page <= 999)) return '頁碼超出範圍';
  const text = String(b.text || '');
  if (text.length > 500) return '書籤文字太長';
  if (!Number.isFinite(Number(b.ts))) return '時間戳不正確';
  return null;
}

async function handleGetBookmarks(req, env) {
  const me = await currentUser(req, env);
  if (!me) return fail('請先登入', 401);
  const rows = await env.DB.prepare(
    'SELECT bkey,manual,item_id,page,text,ts FROM bookmarks WHERE user_id = ?1 ORDER BY ts DESC'
  )
    .bind(me.id)
    .all();
  const list = (rows.results || []).map((r) => ({
    key: r.bkey,
    manual: r.manual,
    id: r.item_id,
    page: r.page,
    text: r.text,
    ts: r.ts,
  }));
  return json({ ok: true, bookmarks: list });
}

/* PUT 接受單個或批量。批量上限 500 條，避免一次請求過大。 */
async function handlePutBookmarks(req, env) {
  const me = await currentUser(req, env);
  if (!me) return fail('請先登入', 401);
  const b = await readJson(req);
  let items = Array.isArray(b.bookmarks) ? b.bookmarks : [b];
  if (items.length > 500) return fail('一次最多 500 條書籤');
  for (const it of items) {
    const err = validBookmarkInput(it);
    if (err) return fail(err, 400);
  }
  const now = Date.now();
  const stmts = items.map((it) =>
    env.DB.prepare(
      `INSERT INTO bookmarks (user_id,bkey,manual,item_id,page,text,ts,updated_at)
         VALUES (?1,?2,?3,?4,?5,?6,?7,?8)
       ON CONFLICT(user_id,bkey) DO UPDATE SET
         manual=excluded.manual, item_id=excluded.item_id,
         page=excluded.page, text=excluded.text,
         ts=excluded.ts, updated_at=excluded.updated_at`
    ).bind(
      me.id,
      String(it.key),
      normManual(it.manual),
      String(it.id || ''),
      parseInt(it.page, 10),
      String(it.text || ''),
      Math.round(Number(it.ts)),
      now
    )
  );
  if (stmts.length) await env.DB.batch(stmts);
  return json({ ok: true, count: items.length, updated_at: now });
}

/* 刪除：body { keys: [...] } 或 { key: '...' } */
async function handleDeleteBookmark(req, env) {
  const me = await currentUser(req, env);
  if (!me) return fail('請先登入', 401);
  const b = await readJson(req);
  let keys = Array.isArray(b.keys) ? b.keys : (b.key ? [b.key] : []);
  keys = keys.map((k) => String(k)).filter((k) => k && k.length <= 160);
  if (!keys.length) return fail('缺少書籤識別碼');
  if (keys.length > 500) return fail('一次最多 500 條');
  const stmts = keys.map((k) =>
    env.DB.prepare('DELETE FROM bookmarks WHERE user_id = ?1 AND bkey = ?2').bind(me.id, k)
  );
  await env.DB.batch(stmts);
  return json({ ok: true, deleted: keys.length });
}

/* 進度（增強層）：讀取學習進度（visited 集合 / days / last）
 * 與原 /api/progress（閱讀位置）並存，兩者互不覆蓋。
 */
async function handleGetStudy(req, env) {
  const me = await currentUser(req, env);
  if (!me) return fail('請先登入', 401);
  const row = await env.DB.prepare('SELECT data,updated_at FROM study WHERE user_id = ?1').bind(me.id).first();
  let data = {};
  if (row && row.data) {
    try { data = JSON.parse(row.data); } catch (e) { data = {}; }
  }
  return json({ ok: true, study: data, updated_at: row ? row.updated_at : 0 });
}

async function handlePutStudy(req, env) {
  const me = await currentUser(req, env);
  if (!me) return fail('請先登入', 401);
  const b = await readJson(req);
  const study = b.study;
  if (!study || typeof study !== 'object' || Array.isArray(study)) return fail('資料格式不正確');
  // 上限 64KB，避免塞入任意大物件
  const payload = JSON.stringify(study);
  if (payload.length > 65536) return fail('進度資料太大');
  const now = Date.now();
  await env.DB.prepare(
    `INSERT INTO study (user_id,data,updated_at) VALUES (?1,?2,?3)
       ON CONFLICT(user_id) DO UPDATE SET data=excluded.data, updated_at=excluded.updated_at`
  )
    .bind(me.id, payload, now)
    .run();
  return json({ ok: true, updated_at: now });
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';

    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });

    try {
      if (path === '/api/health') return json({ ok: true, service: 'karuna-sync', ts: Date.now() });
      if (path === '/api/register' && req.method === 'POST') return handleRegister(req, env);
      if (path === '/api/login' && req.method === 'POST') return handleLogin(req, env);
      if (path === '/api/google' && req.method === 'POST') return handleGoogle(req, env);
      if (path === '/api/logout' && req.method === 'POST') return handleLogout(req, env);
      if (path === '/api/password' && req.method === 'POST') return handlePassword(req, env);
      if (path === '/api/me' && req.method === 'GET') return handleMe(req, env);
      if (path === '/api/progress' && req.method === 'GET') return handleGetProgress(req, env);
      if (path === '/api/progress' && req.method === 'PUT') return handlePutProgress(req, env);
      if (path === '/api/bookmarks' && req.method === 'GET') return handleGetBookmarks(req, env);
      if (path === '/api/bookmarks' && req.method === 'PUT') return handlePutBookmarks(req, env);
      if (path === '/api/bookmarks' && req.method === 'DELETE') return handleDeleteBookmark(req, env);
      if (path === '/api/study' && req.method === 'GET') return handleGetStudy(req, env);
      if (path === '/api/study' && req.method === 'PUT') return handlePutStudy(req, env);
      return fail('找不到路徑', 404);
    } catch (e) {
      return fail('伺服器錯誤：' + (e && e.message ? e.message : 'unknown'), 500);
    }
  },
};
