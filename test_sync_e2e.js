// 實測：Worker 同步層在真實瀏覽器 —— 登入 → 寫書籤/進度 → 同步 → 清空 → 拉回
const SITE = 'https://karuna-ki-enhanced-v2.pages.dev';
const API = 'https://karuna-sync.tianyuanbuddhistschool.workers.dev';

(async function () {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  let targets = [];
  for (let i = 0; i < 30; i++) {
    try { targets = await (await fetch('http://127.0.0.1:9224/json/list')).json(); if (targets.some(t => t.type === 'page')) break; } catch (e) {}
    await sleep(500);
  }
  const page = targets.find(t => t.type === 'page');
  if (!page) { console.log('FAIL no page'); process.exit(1); }
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let seq = 0; const pending = {};
  ws.onmessage = ev => { const m = JSON.parse(ev.data); if (m.id && pending[m.id]) { pending[m.id](m); delete pending[m.id]; } };
  function send(method, params) { return new Promise(res => { const id = ++seq; pending[id] = res; ws.send(JSON.stringify({ id, method, params: params || {} })); }); }
  async function ev(expr) { const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); return r.result && r.result.result ? r.result.result.value : null; }

  const results = [];
  function check(name, pass, detail) { results.push(pass); console.log((pass ? 'PASS' : 'FAIL') + ' | ' + name + ' | ' + detail); }

  // 註冊／登入測試帳號（Worker 直接註冊，然後前端注入 token）
  const email = `e2e_${Date.now()}@karuna.test`;
  const password = 'E2Ee2eE2e2026!';
  let token = '';
  {
    const r = await fetch(API + '/api/register', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, name: 'E2E' }),
    });
    const j = await r.json();
    token = j.token || '';
    console.log('  測試帳號:', email, 'token=', token ? 'YES' : 'NO');
  }
  if (!token) { ws.close(); process.exit(1); }

  await send('Page.navigate', { url: SITE + '/aimee/index.html?sharecode=GYGKUIROG5' });
  await sleep(6000);

  // 1. 同步層載入
  const hasSync = await ev("typeof window.KKCloudSync === 'object'");
  check('同步層已載入', hasSync === true, 'KKCloudSync=' + hasSync);
  if (!hasSync) { ws.close(); process.exit(2); }

  // 2. 未登入時同步層應該靜默跳過（唔會爆）
  const signedInBefore = await ev("window.KKCloudSync.signedIn()");
  check('未登入時 signedIn=false', signedInBefore === false, 'signedIn=' + signedInBefore);
  const pullNoAuth = await ev("window.KKCloudSync.pull().then(function(){return 'ok';}).catch(function(e){return 'ERR:'+e.message;})");
  check('未登入 pull 唔會拋錯', pullNoAuth === 'ok' || pullNoAuth === null, String(pullNoAuth));

  // 3. 注入 token（模擬原系統登入），觸發同步
  const setRes = await ev(`(function(){localStorage.setItem('kk_tk', ${JSON.stringify(token)}); localStorage.setItem('kk_ue', ${JSON.stringify(email)}); return localStorage.getItem('kk_tk') ? 'set' : 'failed';})()`);
  console.log('  注入 token 結果:', setRes);
  await sleep(1500);
  const signedInAfter = await ev("window.KKCloudSync.signedIn()");
  check('登入後 signedIn=true', signedInAfter === true, 'signedIn=' + signedInAfter);

  // 4. 寫本地書籤 + 進度
  await ev(`(function(){
    var bm = JSON.parse(localStorage.getItem('kk_enhance_bookmarks_v1')||'{}');
    if(!bm.aimee) bm.aimee=[];
    bm.aimee.unshift({key:'aimee|e2e_item|3',id:'e2e_item',p:3,text:'E2E 書籤測試',ts:Date.now()});
    localStorage.setItem('kk_enhance_bookmarks_v1', JSON.stringify(bm));
    var pr = JSON.parse(localStorage.getItem('kk_enhance_progress_v1')||'{}');
    if(!pr.aimee) pr.aimee={visited:{},days:[],last:1,first:Date.now()};
    pr.aimee.visited['9']=1; pr.aimee.last=9; pr.aimee.days=['2026-12-05'];
    localStorage.setItem('kk_enhance_progress_v1', JSON.stringify(pr));
    return 'written';
  })()`);
  console.log('  本地已寫入書籤 + 進度，等待同步…');
  await ev("window.KKCloudSync.push()");
  await sleep(2500);

  // 5. 雲端確認（直接打 Worker API）
  const authH = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token };
  let bmRes = await (await fetch(API + '/api/bookmarks', { headers: authH })).json();
  let bmList = bmRes.bookmarks || [];
  const hasItem = bmList.some(b => String(b.key).indexOf('e2e_item') >= 0);
  check('書籤已上雲', hasItem, '雲端書籤數=' + bmList.length);

  let prRes = await (await fetch(API + '/api/study', { headers: authH })).json();
  const study = prRes.study || {};
  const visitedHas9 = study.aimee && study.aimee.visited && study.aimee.visited['9'];
  check('進度已上雲', !!visitedHas9, '雲端 aimee.visited=' + JSON.stringify(study.aimee ? Object.keys(study.aimee.visited || {}) : []));

  // 6. 清空本地 → 拉回
  await ev(`(function(){
    localStorage.setItem('kk_enhance_bookmarks_v1', JSON.stringify({aimee:[],vincent:[]}));
    localStorage.setItem('kk_enhance_progress_v1', JSON.stringify({aimee:{visited:{},days:[],last:1,first:Date.now()},vincent:{visited:{},days:[],last:1,first:Date.now()}}));
    return 'cleared';
  })()`);
  await ev("window.KKCloudSync.pull()");
  await sleep(2000);
  const restored = await ev("(function(){var b=JSON.parse(localStorage.getItem('kk_enhance_bookmarks_v1')||'{}');var p=JSON.parse(localStorage.getItem('kk_enhance_progress_v1')||'{}');return JSON.stringify({bm:(b.aimee||[]).length,visited:Object.keys((p.aimee||{}).visited||{}),last:(p.aimee||{}).last});})()");
  console.log('  拉回後本地:', restored);
  const rj = JSON.parse(restored || '{}');
  check('清空後能拉回雲端資料', rj.bm > 0 && rj.last === 9, '書籤數=' + rj.bm + ' 進度頁=' + rj.last);

  // 7. 未登入（無 token）狀態下，本地功能仍然正常
  await ev(`localStorage.removeItem('kk_tk'); return 'removed';`);
  await sleep(800);
  const stillWorks = await ev("typeof window.KKEnhance === 'object' || !!localStorage.getItem('kk_enhance_bookmarks_v1')");
  check('未登入本地功能不受影響', !!stillWorks, 'enhance=' + stillWorks);

  // 8. 前端不再呼叫 Firestore
  const firestoreCalls = await ev("(function(){var p=performance.getEntriesByType('resource').map(function(r){return r.name;}).filter(function(n){return n.indexOf('firestore.googleapis.com')>=0;});return p.length;})()");
  check('前端冇呼叫 Firestore', firestoreCalls === 0, 'firestore 請求數=' + firestoreCalls);

  const passed = results.filter(Boolean).length;
  console.log('\n===== 端到端: ' + passed + '/' + results.length + ' 通過 =====');
  ws.close();
  process.exit(passed === results.length ? 0 : 2);
})().catch(e => { console.log('ERR', e.message, e.stack); process.exit(1); });
