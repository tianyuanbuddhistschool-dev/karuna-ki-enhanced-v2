/* 隨身練習 · 端到端實測（靜音 Chrome / CDP）
   覆蓋：UI、連續播放、靜默計時、自動接段、BGM duck、媒體會話、語言切換、
         暫停／繼續、停止、揸車安全、入口可達、手機版        */
const CDP = 'http://127.0.0.1:9260';
const BASE = process.env.URL_BASE || 'https://staging.karuna-ki-enhanced-v2.pages.dev';
const SC = '?sharecode=GYGKUIROG5&v=6';
const sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0;
const log = (ok, name, extra) => { ok ? pass++ : fail++; console.log((ok ? 'PASS' : 'FAIL') + ' | ' + name + (extra ? ' | ' + extra : '')); };

(async () => {
  const tabs = await (await fetch(CDP + '/json/list')).json();
  const page = tabs.find(t => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise(r => ws.onopen = r);
  let n = 0; const pend = {};
  const netReqs = [];
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.method === 'Network.requestWillBeSent') netReqs.push(m.params.request.url);
    if (m.id && pend[m.id]) { pend[m.id](m); delete pend[m.id]; }
  };
  const send = (method, params) => new Promise(r => { const id = ++n; pend[id] = r; ws.send(JSON.stringify({ id, method, params: params || {} })); });
  const ev = async x => {
    const r = await send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true });
    if (r.result && r.result.exceptionDetails) return { __err: r.result.exceptionDetails.text };
    return r.result && r.result.result ? r.result.result.value : null;
  };
  const nav = async u => { await send('Page.navigate', { url: u }); await sleep(6000); };
  // 真實滑鼠點擊（程式化 .click() 唔算 user gesture，audio 會被擋）
  const realClick = async sel => {
    const box = await ev(`(function(){var e=document.querySelector(${JSON.stringify(sel)});if(!e)return null;var b=e.getBoundingClientRect();return {x:b.x+b.width/2,y:b.y+b.height/2};})()`);
    if (!box || box.__err) return false;
    for (const type of ['mousePressed', 'mouseReleased']) {
      await send('Input.dispatchMouseEvent', { type, x: box.x, y: box.y, button: 'left', clickCount: 1 });
      await sleep(60);
    }
    return true;
  };
  const setVp = (w, h) => send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: w < 500 });

  await send('Runtime.enable'); await send('Page.enable'); await send('Network.enable');

  /* ================= A. 頁面與 UI ================= */
  await setVp(390, 844);
  await nav(BASE + '/practice.html' + SC);
  const ui = await ev(`(() => {
    var cards = [].slice.call(document.querySelectorAll('#cards .card'));
    return {
      title: document.title,
      h1: (document.querySelector('h1') || {}).textContent,
      cards: cards.length,
      ids: cards.map(function(c){return c.getAttribute('data-s')}),
      carFlag: !!document.querySelector('.card.safety-flag'),
      langBtn: (document.getElementById('langBtn') || {}).textContent,
      ready: !!(window.KKP && window.KKP.info().ready),
      overflowX: document.documentElement.scrollWidth > window.innerWidth + 1
    };
  })()`);
  log(!!(ui && ui.title.indexOf('隨身練習') >= 0), '頁面標題正確', ui && ui.title);
  log(!!(ui && ui.cards === 5), '五張卡（3 情境 + 2 呼吸法）', ui && ui.cards + ' 張');
  log(!!(ui && ui.ids && ui.ids.join(',') === 'walk,ride,drive,violet,firedragon'), '卡片順序 walk/ride/drive/violet/firedragon', ui && ui.ids);
  log(!!(ui && ui.carFlag), '揸車卡有安全標記');
  log(!!(ui && ui.langBtn === '粵語'), '語言掣預設粵語', ui && ui.langBtn);
  log(!!(ui && ui.ready), 'practice.json 已載入');
  log(!!(ui && !ui.overflowX), '手機版無橫向溢出');

  /* ================= B. 行住練：連續播放 ================= */
  netReqs.length = 0;
  await realClick('.card[data-s="walk"]');
  await sleep(3500);
  const s1 = await ev('window.KKP.info()');
  log(!!(s1 && s1.active && s1.scene === 'walk'), '點卡片進入播放畫面', s1 && s1.scene);
  log(!!(s1 && s1.auTime > 0.3), '語音真正播放中', s1 && ('t=' + s1.auTime.toFixed(2) + 's'));
  log(!!(s1 && Math.abs(s1.bgmVol - 0.65) < 0.02 && !s1.bgmPaused), 'BGM 同步播放且 duck 到 0.65', s1 && ('vol=' + s1.bgmVol));
  log(!!(s1 && s1.media === 'playing'), '媒體會話 playing', s1 && s1.media);
  const audioReq = netReqs.filter(u => u.indexOf('karuna-ki-practice-audio') >= 0);
  log(audioReq.length >= 1 && audioReq[0].indexOf('/yue/w01.mp3') >= 0, '請求正確粵語音檔 w01', audioReq[0] || 'none');

  // 等 w01 播完（10.44s）+ 5 秒靜默 → 應自動跳到第 2 段（輪詢，唔靠死等）
  const waitFor = async (expr, maxMs) => {
    const t0 = Date.now();
    while (Date.now() - t0 < maxMs) {
      const v = await ev(expr);
      if (v && !v.__err) return v;
      await sleep(600);
    }
    return null;
  };
  const jumped = await waitFor('(window.KKP.info().idx >= 1 ? window.KKP.info() : null)', 32000);
  log(!!jumped, '播完自動接去第 2 段（免觸控）', jumped ? ('idx=' + jumped.idx + ' src=' + (jumped.auSrc.split('/').pop() || '')) : 'timeout');
  const prog = await ev("document.getElementById('progBar').style.width");
  log(!!(prog && parseFloat(prog) > 0), '進度條有進展', prog);

  // 靜默狀態偵測（跳到第 2 段播完後會進入靜默 10s）
  await sleep(200);
  const silentSeen = await ev(`(function(){
    // 用 MutationObserver 抓 silence class（短暫）
    return new Promise(function(res){
      var st=document.getElementById('stage'), got=false;
      var mo=new MutationObserver(function(){ if(st.classList.contains('silence')) got=true; });
      mo.observe(st,{attributes:true,attributeFilter:['class']});
      setTimeout(function(){ mo.disconnect(); res(got || st.classList.contains('silence')); }, 9000);
    });
  })()`);
  log(!!silentSeen, '靜默段有顯示「保持」狀態（呼吸圈）');

  /* ---------- 暫停 / 繼續 ---------- */
  await realClick('#btnPause');
  await sleep(700);
  const p1 = await ev('window.KKP.info()');
  log(!!(p1 && p1.paused && p1.media === 'paused'), '暫停生效且媒體會話 paused', p1 && ('paused=' + p1.paused + ' media=' + p1.media));
  await realClick('#btnPause');
  await sleep(1200);
  const p2 = await ev('window.KKP.info()');
  log(!!(p2 && !p2.paused), '繼續播放生效');

  /* ---------- 停止 ---------- */
  await realClick('#btnStop');
  await sleep(900);
  const st = await ev(`(() => ({
    pickShown: !document.getElementById('pick').classList.contains('hidden'),
    playHidden: document.getElementById('play').classList.contains('hidden'),
    auSrc: document.getElementById('au').getAttribute('src') || '',
    active: window.KKP.info().active
  }))()`);
  log(!!(st && st.pickShown && st.playHidden && !st.active), '停止後返回選擇畫面');
  log(!!(st && !st.auSrc), '停止後音源已釋放');

  /* ================= C. 揸車安全版 ================= */
  await realClick('.card[data-s="drive"]');
  await sleep(3200);
  const dv = await ev(`(() => {
    var i = window.KKP.info();
    var sb = document.getElementById('safetyBox');
    return {
      scene: i.scene, loop: i.loop, bgmVol: i.bgmVol,
      safetyVisible: !sb.classList.contains('hidden'),
      safetyText: sb.textContent,
      playing: i.auTime > 0.2
    };
  })()`);
  log(!!(dv && dv.scene === 'drive' && dv.playing), '揸車版可播放', dv && ('t ok=' + dv.playing));
  log(!!(dv && dv.loop === true), '揸車版設定為循環');
  log(!!(dv && Math.abs(dv.bgmVol - 0.55) < 0.02), '揸車版 BGM 更細（0.55）', dv && dv.bgmVol);
  log(!!(dv && dv.safetyVisible && /安全/.test(dv.safetyText)), '⚠️ 安全提示已顯示', dv && dv.safetyText.slice(0, 30));
  log(!!(dv && /閉眼|閉上眼|唔需要閉眼/.test(dv.safetyText)), '安全提示明確講唔需要閉眼');
  await ev('window.KKP.stop()');
  await sleep(600);

  /* ================= D. 四語切換 ================= */
  const langTests = [['zho', '行走练习'], ['eng', 'Walking Practice'], ['vie', 'Thực hành khi đi bộ']];
  for (const [lc, expect] of langTests) {
    // 用 UI 語言掣循環到目標語言
    await ev(`window.KKP.setLang('${lc}')`);
    await sleep(300);
    const t = await ev(`(() => {
      var c = document.querySelector('.card[data-s="walk"] .nm');
      return c ? c.textContent : '';
    })()`);
    log(!!(t && t.indexOf(expect) >= 0), '語言切換 ' + lc + ' 卡片標題正確', t);
  }
  // 播放中切換語言 → 用播放畫面嘅語言掣（#pLang，之前被全屏遮住嘅缺陷已修）
  await realClick('.card[data-s="walk"]');
  await sleep(2500);
  const before = await ev('window.KKP.info()');
  const plangExists = await ev("!!document.getElementById('pLang')");
  log(!!plangExists, '播放畫面有語言掣（唔會被遮住）');
  await realClick('#pLang');
  await sleep(2600);
  const after = await ev('window.KKP.info()');
  log(!!(after && after.lang !== before.lang), '播放中可切換語言', (before && before.lang) + ' → ' + (after && after.lang));
  log(!!(after && after.auSrc.indexOf('/practice/' + after.lang + '/') >= 0), '切換後音檔已用新語言', after && after.lang + ' / ' + after.auSrc.split('/').pop());
  await ev('window.KKP.stop()');
  await sleep(500);

  /* ================= E. 入口可達 ================= */
  await nav(BASE + '/' + SC);
  const entry = await ev(`(function(){
    var b=document.getElementById('kfe-btn'); if(!b) return {err:'no btn'};
    b.click();
    var menu=document.getElementById('kfe-menu');
    var links=[].slice.call(menu.querySelectorAll('a')).map(function(a){return {t:a.textContent, h:a.getAttribute('href')}});
    return {open:menu.classList.contains('open'), links:links};
  })()`);
  log(!!(entry && entry.open), '✧ 場景選單可打開');
  const pl = entry && entry.links && entry.links.filter(l => /隨身練習/.test(l.t))[0];
  log(!!pl, '選單有「隨身練習」入口', pl && pl.t.slice(0, 20));
  log(!!(pl && /practice\.html/.test(pl.h)), '入口連結正確', pl && pl.h);

  /* ================= F. 桌面版 ================= */
  await setVp(1440, 900);
  await nav(BASE + '/practice.html' + SC);
  const desk = await ev(`(() => ({
    cards: document.querySelectorAll('#cards .card').length,
    overflowX: document.documentElement.scrollWidth > window.innerWidth + 1
  }))()`);
  log(!!(desk && desk.cards === 5), '桌面版五卡正常');
  log(!!(desk && !desk.overflowX), '桌面版無橫向溢出');

  console.log('---------------------------------------');
  console.log('TOTAL: ' + pass + ' PASS / ' + fail + ' FAIL');
  ws.close();
  process.exit(fail === 0 ? 0 : 1);
})().catch(e => { console.error('ERR', e); process.exit(1); });
