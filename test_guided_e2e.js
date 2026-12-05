// 實測引導頁：語音 + BGM 由新獨立音頻站載入，真 MP3（magic byte），無 HTML 假檔
const SITE = 'https://karuna-ki-enhanced-v2.pages.dev';
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async function () {
  let targets = [];
  for (let i = 0; i < 30; i++) {
    try { targets = await (await fetch('http://127.0.0.1:9225/json/list')).json(); if (targets.some(t => t.type === 'page')) break; } catch (e) {}
    await sleep(500);
  }
  const page = targets.find(t => t.type === 'page');
  if (!page) { console.log('FAIL no page'); process.exit(1); }
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let seq = 0; const pending = {}; const audioRes = [];
  ws.onmessage = ev => {
    const m = JSON.parse(ev.data);
    if (m.id && pending[m.id]) { pending[m.id](m); delete pending[m.id]; }
    if (m.method === 'Network.responseReceived' && /\.mp3/i.test(m.params.response.url)) {
      audioRes.push({ url: m.params.response.url, status: m.params.response.status, mime: m.params.response.mimeType });
    }
  };
  function send(method, params) { return new Promise(res => { const id = ++seq; pending[id] = res; ws.send(JSON.stringify({ id, method, params: params || {} })); }); }
  async function ev(expr) { const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); return r.result && r.result.result ? r.result.result.value : null; }

  const results = [];
  function check(name, pass, detail) { results.push(pass); console.log((pass ? 'PASS' : 'FAIL') + ' | ' + name + ' | ' + detail); }

  await send('Network.enable');

  // ---- Aimee 引导页 ----
  await send('Page.navigate', { url: SITE + '/aimee/guided/l1.html?sharecode=GYGKUIROG5' });
  await sleep(6000);
  const aVar = await ev("({audio:AUDIO_ORIGIN,bgm:BGM_SRC,parts:M.parts.length,title:document.getElementById('lessonTitle').textContent})");
  check('Aimee 音频站=新独立v2', aVar && /aimee-audio-v2/.test(aVar.audio), JSON.stringify(aVar && aVar.audio));
  check('Aimee BGM=新独立站', aVar && /karuna-ki-bgm-audio/.test(aVar.bgm), JSON.stringify(aVar && aVar.bgm));
  check('Aimee 课程已载入', aVar && aVar.parts === 8, 'parts=' + (aVar && aVar.parts));
  const aSrc = await ev("({au:document.getElementById('au').src,bgm:document.getElementById('bgm').src,auReady:document.getElementById('au').readyState,bgmReady:document.getElementById('bgm').readyState,auErr:document.getElementById('au').error&&document.getElementById('au').error.code,bgmErr:document.getElementById('bgm').error&&document.getElementById('bgm').error.code})");
  check('Aimee 语音 src 指向v2', aSrc && /aimee-audio-v2/.test(aSrc.au), JSON.stringify(aSrc && aSrc.au));
  check('Aimee 语音无 error', aSrc && !aSrc.auErr, 'err=' + (aSrc && aSrc.auErr));
  check('Aimee BGM 无 error', aSrc && !aSrc.bgmErr, 'err=' + (aSrc && aSrc.bgmErr) + ' ready=' + (aSrc && aSrc.bgmReady));

  // ---- Vincent 引导页 ----
  await send('Page.navigate', { url: SITE + '/vincent/guided/l1.html?sharecode=GYGKUIROG5' });
  await sleep(6000);
  const vVar = await ev("({audio:AUDIO_ORIGIN,bgm:BGM_SRC,parts:M.parts.length})");
  check('Vincent 音频站=新独立v2', vVar && /vincent-audio-v2/.test(vVar.audio), JSON.stringify(vVar && vVar.audio));
  check('Vincent BGM=新独立站', vVar && /karuna-ki-bgm-audio/.test(vVar.bgm), JSON.stringify(vVar && vVar.bgm));
  const vSrc = await ev("({au:document.getElementById('au').src,auErr:document.getElementById('au').error&&document.getElementById('au').error.code})");
  check('Vincent 语音 src 指向v2', vSrc && /vincent-audio-v2/.test(vSrc.au), JSON.stringify(vSrc && vSrc.au));
  check('Vincent 语音无 error', vSrc && !vSrc.auErr, 'err=' + (vSrc && vSrc.auErr));

  // ---- 网络层：所有 mp3 响应必须真 audio（唔好 HTML 假档）----
  audioRes.forEach(function (r, i) {
    check('mp3响应#' + (i + 1) + ' 真audio', r.status === 200 && /audio/.test(r.mime), r.status + ' ' + r.mime + ' | ' + r.url.slice(0, 95));
  });

  const pass = results.every(Boolean);
  console.log('\n结果: ' + results.filter(Boolean).length + '/' + results.length + ' 通过');
  console.log(pass ? 'PASS 引导页音频修复验证通过' : 'FAIL 仍有失败项');
  ws.close();
  process.exit(pass ? 0 : 2);
})().catch(e => { console.log('ERR', e.message); process.exit(1); });
