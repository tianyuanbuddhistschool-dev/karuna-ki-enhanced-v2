/* 驗證：帳號被刪後，客戶端死 token 會自動清走（唔會一直 401 重試） */
const CDP = process.env.CDP || 'http://127.0.0.1:9270';
const BASE = process.env.URL_BASE || 'https://staging.karuna-ki-enhanced-v2.pages.dev';
const sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0;
const log = (ok, n, x) => { ok ? pass++ : fail++; console.log((ok ? 'PASS' : 'FAIL') + ' | ' + n + (x ? ' | ' + x : '')); };

(async () => {
  const tabs = await (await fetch(CDP + '/json/list')).json();
  const page = tabs.find(t => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise(r => ws.onopen = r);
  let n = 0; const pend = {};
  ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pend[m.id]) { pend[m.id](m); delete pend[m.id]; } };
  const send = (m, p) => new Promise(r => { const id = ++n; pend[id] = r; ws.send(JSON.stringify({ id, method: m, params: p || {} })); });
  const ev = async x => { const r = await send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true }); return r.result && r.result.result ? r.result.result.value : null; };

  await send('Runtime.enable'); await send('Page.enable');

  // 服務端：已刪帳號嘅 token 應該 401
  const srv = await fetch('https://karuna-sync.tianyuanbuddhistschool.workers.dev/api/me', {
    headers: { Authorization: 'Bearer deadbeefdeadbeefdeadbeef' }
  });
  log(srv.status === 401 || srv.status === 403, 'Worker 對無效 token 回 401/403', 'status=' + srv.status);

  await send('Page.navigate', { url: BASE + '/?sharecode=GYGKUIROG5' });
  await sleep(3500);
  await ev(`localStorage.setItem('kk_tk','deadbeefdeadbeefdeadbeef'); localStorage.setItem('kk_enhance_bookmarks_v1', JSON.stringify({aimee:[],vincent:[]})); 'set'`);
  const before = await ev(`localStorage.getItem('kk_tk')`);
  log(!!before, '已寫入假 token（模擬帳號被刪後嘅殘留）', String(before).slice(0, 12));

  await send('Page.navigate', { url: BASE + '/aimee/index.html?sharecode=GYGKUIROG5' });
  await sleep(6000);
  const after = await ev(`localStorage.getItem('kk_tk')`);
  log(!after, '殘留 token 已被自動清除', after ? '仍然存在：' + String(after).slice(0, 12) : '已清空');

  const flag = await ev(`(function(){var b=document.querySelector('.kk-sync-btn');return b?b.textContent.trim():null})()`);
  log(!flag || /未登入/.test(flag), '介面顯示未登入（唔會扮已同步）', flag || 'n/a');

  console.log('---------------------------------------');
  console.log(`TOTAL: ${pass} PASS / ${fail} FAIL`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('ERR', e.message); process.exit(1); });
