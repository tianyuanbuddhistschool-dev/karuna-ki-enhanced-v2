// 實測場景式語音引導：載入 / 符號圖 / 語音 src / 逐步流程 / 控制掣 / 完成頁
const SITE = 'https://karuna-ki-enhanced-v2.pages.dev';
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async function () {
  let targets = [];
  for (let i = 0; i < 30; i++) {
    try { targets = await (await fetch('http://127.0.0.1:9226/json/list')).json(); if (targets.some(t => t.type === 'page')) break; } catch (e) {}
    await sleep(500);
  }
  const page = targets.find(t => t.type === 'page');
  if (!page) { console.log('FAIL no page'); process.exit(1); }
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let seq = 0; const pending = {}; const netErr = [];
  ws.onmessage = ev => {
    const m = JSON.parse(ev.data);
    if (m.id && pending[m.id]) { pending[m.id](m); delete pending[m.id]; }
    if (m.method === 'Network.responseReceived' && m.params.response.status >= 400) {
      netErr.push(m.params.response.status + ' ' + m.params.response.url);
    }
  };
  function send(method, params) { return new Promise(res => { const id = ++seq; pending[id] = res; ws.send(JSON.stringify({ id, method, params: params || {} })); }); }
  async function ev(expr) { const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); return r.result && r.result.result ? r.result.result.value : null; }

  const results = [];
  function check(name, pass, detail) { results.push(pass); console.log((pass ? 'PASS' : 'FAIL') + ' | ' + name + ' | ' + detail); }

  await send('Network.enable');

  // ===== 场景1：远距疗愈 =====
  await send('Page.navigate', { url: SITE + '/flow.html?s=distance&sharecode=GYGKUIROG5' });
  await sleep(4500);
  const d = await ev("({title:document.getElementById('flow-title').textContent,name:document.getElementById('flow-step-name').textContent,syms:document.querySelectorAll('#flow-symbols img').length,dots:document.querySelectorAll('.flow-dot').length,au:document.getElementById('flow-audio').src,btn:document.getElementById('flow-play').textContent})");
  check('远距标题正确', /遠距/.test(d.title), d.title);
  check('远距首步名称', d.name && d.name.length > 0, d.name);
  check('远距进度点=15', d.dots === 15, 'dots=' + d.dots);
  check('远距语音 src=v2', /aimee-audio-v2/.test(d.au), d.au);
  check('远距开始掣存在', d.btn === '開始', d.btn);

  // 按开始 -> 播第一步 -> 暂停
  await send('Runtime.evaluate', { expression: "document.getElementById('flow-play').click()" });
  await sleep(1200);
  const playState = await ev("({btn:document.getElementById('flow-play').textContent,paused:document.getElementById('flow-audio').paused,ready:document.getElementById('flow-audio').readyState,err:document.getElementById('flow-audio').error&&document.getElementById('flow-audio').error.code})");
  check('远距按开始后播放', playState.btn === '暫停' && playState.paused === false, JSON.stringify(playState));
  check('远距语音 readyState>=2', playState.ready >= 2, 'ready=' + playState.ready);
  check('远距语音无 error', !playState.err, 'err=' + playState.err);

  // 暂停
  await send('Runtime.evaluate', { expression: "document.getElementById('flow-play').click()" });
  await sleep(300);
  const pauseState = await ev("({btn:document.getElementById('flow-play').textContent,paused:document.getElementById('flow-audio').paused})");
  check('远距暂停掣有效', pauseState.btn === '繼續' && pauseState.paused === true, JSON.stringify(pauseState));

  // 下一步 -> 到第2步
  await send('Runtime.evaluate', { expression: "document.getElementById('flow-next').click()" });
  await sleep(800);
  const step2 = await ev("({no:document.getElementById('flow-step-no').textContent,name:document.getElementById('flow-step-name').textContent})");
  check('远距下一步=步骤2', /2\s*\/\s*15/.test(step2.no), step2.no + ' ' + step2.name);

  // 符号步：跳到 Harth 传心（第8步 index7）
  await send('Runtime.evaluate', { expression: "document.querySelectorAll('.flow-dot')[7].click()" });
  await sleep(1000);
  const symState = await ev("({name:document.getElementById('flow-step-name').textContent,syms:[].map.call(document.querySelectorAll('#flow-symbols img'),i=>({src:i.src,ok:i.complete&&i.naturalWidth>0})),cap:[].map.call(document.querySelectorAll('#flow-symbols span'),s=>s.textContent)})");
  check('远距Harth步有符号图', symState.syms.length >= 1, JSON.stringify(symState.syms));
  check('远距符号图真实载入', symState.syms.every(s => s.ok), JSON.stringify(symState.syms));
  check('远距符号说明正确', /哈斯/.test((symState.cap || []).join(' ')), JSON.stringify(symState.cap));

  // ===== 场景2：点化流程 =====
  await send('Page.navigate', { url: SITE + '/flow.html?s=attunement&sharecode=GYGKUIROG5' });
  await sleep(4500);
  const a = await ev("({title:document.getElementById('flow-title').textContent,dots:document.querySelectorAll('.flow-dot').length,name:document.getElementById('flow-step-name').textContent,au:document.getElementById('flow-audio').src})");
  check('点化标题正确', /點化/.test(a.title), a.title);
  check('点化进度点=17', a.dots === 17, 'dots=' + a.dots);
  check('点化语音 src=v2', /aimee-audio-v2/.test(a.au), a.au);

  // 跳到大师级点化（index 11）
  await send('Runtime.evaluate', { expression: "document.querySelectorAll('.flow-dot')[11].click()" });
  await sleep(1200);
  const master = await ev("({name:document.getElementById('flow-step-name').textContent,syms:[].map.call(document.querySelectorAll('#flow-symbols img'),i=>({src:i.src.split('/').pop(),ok:i.complete&&i.naturalWidth>0})),txt:document.getElementById('flow-text').textContent})");
  check('点化大师级步名称', /大師級/.test(master.name), master.name);
  check('点化大师级4符号', master.syms.length === 4, JSON.stringify(master.syms.map(s => s.src)));
  check('点化大师级图全载入', master.syms.every(s => s.ok), JSON.stringify(master.syms));
  check('点化台词含Dumo', /Dumo/.test(master.txt), master.txt.slice(0, 60));

  // 跳到一级点化（index 9）核对四符
  await send('Runtime.evaluate', { expression: "document.querySelectorAll('.flow-dot')[9].click()" });
  await sleep(1000);
  const lvl1 = await ev("({name:document.getElementById('flow-step-name').textContent,syms:[].map.call(document.querySelectorAll('#flow-symbols img'),i=>i.src.split('/').pop())})");
  check('点化一级步名称', /一級/.test(lvl1.name), lvl1.name);
  check('点化一级四符齐', lvl1.syms.length === 4, JSON.stringify(lvl1.syms));

  // 网络错误检查
  const realErr = netErr.filter(x => !/analytics|favicon/.test(x));
  check('无网络错误资源', realErr.length === 0, realErr.slice(0, 3).join(' | ') || 'none');

  const pass = results.every(Boolean);
  console.log('\n结果: ' + results.filter(Boolean).length + '/' + results.length + ' 通过');
  console.log(pass ? 'PASS 场景式语音引导实测通过' : 'FAIL 仍有失败项');
  ws.close();
  process.exit(pass ? 0 : 2);
})().catch(e => { console.log('ERR', e.message); process.exit(1); });
