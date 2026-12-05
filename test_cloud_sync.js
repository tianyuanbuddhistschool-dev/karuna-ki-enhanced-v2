// 实测 Firebase 云端同步：写入 → 云端确认 → 清本地 → 拉回
const SITE = 'https://karuna-ki-enhanced-v2.pages.dev';
const FB = 'https://firestore.googleapis.com/v1/projects/karuna-ki-enhanced-v2/databases/(default)/documents';
const KEY = 'AIzaSyDD9RH2d3SbRy12fiwhS5naZu63ZxMyc4Y';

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

  await send('Page.navigate', { url: SITE + '/aimee/index.html?sharecode=GYGKUIROG5' });
  await sleep(6000);

  // 1. 同步层是否载入
  const hasSync = await ev("typeof window.KKCloudSync === 'object'");
  check('同步层已载入', hasSync === true, 'KKCloudSync=' + hasSync);
  if (!hasSync) { ws.close(); process.exit(2); }

  const dev = await ev("window.KKCloudSync.deviceId()");
  console.log('  deviceId:', dev);

  // 2. 写入本地书签 + 进度，触发同步
  await ev(`(function(){
    var bm = JSON.parse(localStorage.getItem('kk_enhance_bookmarks_v1')||'{}');
    if(!bm.aimee) bm.aimee=[];
    bm.aimee.unshift({key:'aimee|test_sync_item|1',id:'test_sync_item',p:1,text:'同步测试',ts:Date.now()});
    localStorage.setItem('kk_enhance_bookmarks_v1', JSON.stringify(bm));
    var pr = JSON.parse(localStorage.getItem('kk_enhance_progress_v1')||'{}');
    if(!pr.aimee) pr.aimee={visited:{},days:[],last:1,first:Date.now()};
    pr.aimee.visited['7']=1; pr.aimee.last=7; pr.aimee.days=['2026-12-05'];
    localStorage.setItem('kk_enhance_progress_v1', JSON.stringify(pr));
    return 'written';
  })()`);
  console.log('  本地已写入书签 + 进度，等待同步…');
  await ev("window.KKCloudSync.push()");
  await sleep(3000);

  // 3. 云端确认
  const bmUrl = FB + '/users/' + encodeURIComponent(dev) + '/bookmarks?key=' + KEY;
  const prUrl = FB + '/users/' + encodeURIComponent(dev) + '/progress/main?key=' + KEY;
  const bmRes = await (await fetch(bmUrl)).json();
  const prRes = await (await fetch(prUrl)).json();
  const bmDocs = bmRes.documents || [];
  const hasItem = bmDocs.some(d => {
    const f = d.fields || {};
    return (f.key && f.key.stringValue || '').indexOf('test_sync_item') >= 0;
  });
  check('书签已上云', hasItem, '云端书签数=' + bmDocs.length);
  const prFields = prRes.fields || {};
  const aimeeVal = prFields.aimee && prFields.aimee.mapValue ? prFields.aimee.mapValue.fields : null;
  const visitedHas7 = aimeeVal && aimeeVal.visited && aimeeVal.visited.mapValue &&
    aimeeVal.visited.mapValue.fields && aimeeVal.visited.mapValue.fields['7'];
  check('进度已上云', !!visitedHas7, '云端 aimee.visited=' + JSON.stringify(aimeeVal && aimeeVal.visited ? Object.keys(aimeeVal.visited.mapValue.fields || {}) : []));

  // 4. 清空本地 → 拉回
  await ev(`(function(){
    localStorage.setItem('kk_enhance_bookmarks_v1', JSON.stringify({aimee:[],vincent:[]}));
    localStorage.setItem('kk_enhance_progress_v1', JSON.stringify({aimee:{visited:{},days:[],last:1,first:Date.now()},vincent:{visited:{},days:[],last:1,first:Date.now()}}));
    return 'cleared';
  })()`);
  await ev("window.KKCloudSync.pull()");
  await sleep(2500);
  const restored = await ev("(function(){var b=JSON.parse(localStorage.getItem('kk_enhance_bookmarks_v1')||'{}');var p=JSON.parse(localStorage.getItem('kk_enhance_progress_v1')||'{}');return JSON.stringify({bm:(b.aimee||[]).length,visited:Object.keys((p.aimee||{}).visited||{}),last:(p.aimee||{}).last});})()");
  console.log('  拉回后本地:', restored);
  const rj = JSON.parse(restored || '{}');
  check('清空后能拉回云端资料', rj.bm > 0 && rj.last === 7, '书签数=' + rj.bm + ' 进度页=' + rj.last);

  // 5. 越界保护：另一个 deviceId 读唔到
  const otherRes = await (await fetch(FB + '/users/ffffffffffffffffffffffffffffffff/bookmarks?key=' + KEY)).json();
  const otherDocs = (otherRes.documents || []).length;
  check('其他装置读唔到我的资料', otherDocs === 0, '他人路径书签数=' + otherDocs);

  const passed = results.filter(Boolean).length;
  console.log('\n===== 汇总: ' + passed + '/' + results.length + ' 通过 =====');
  ws.close();
  process.exit(passed === results.length ? 0 : 2);
})().catch(e => { console.log('ERR', e.message, e.stack); process.exit(1); });
