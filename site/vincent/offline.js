/* WIN神 慈悲靈氣 — 離線語音下載器 v1
   把 MP3 存入 Cache Storage，之後冇網絡、飛航模式都播得。
   首次使用會自動詢問（一個確認），之後每次開啟自動續傳，唔會再問。 */
(function () {
  'use strict';

  var MANUAL = window.MANUAL_ID || 'aimee';
  var OTHER = MANUAL === 'aimee' ? 'vincent' : 'aimee';
  var ROOT = new URL('../', location.href).pathname;        // 例如 /aimee/
  var ORIGIN = location.origin;
  var CACHE = 'kk-audio-v1';
  var PLAN_KEY = 'kk_dl_plan_v1';
  var LANGS = [['yue', '粵語'], ['zho', '普通話'], ['eng', 'English'], ['vie', 'Tiếng Việt']];
  var SIZE = {
    aimee: { yue: 65, zho: 60, eng: 67, vie: 61 },
    vincent: { yue: 53, zho: 49, eng: 55, vie: 50 }
  };
  var NAME = { aimee: 'Aimee 導師手冊', vincent: 'Vincent 慈悲靈氣手冊' };
  var CONCURRENCY = 14;

  var st = {
    mode: 'idle', running: false, stop: false,
    total: 0, done: 0, fail: 0, startedAt: 0,
    plan: null, listCache: {}, have: null
  };
  var ui = {};
  var saveTimer = null;

  /* ---------- 小工具 ---------- */
  function $(id) { return document.getElementById(id); }
  function T(k, v) { return window.KK_I18N ? window.KK_I18N.t(k, v) : k; }
  function fmt(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function sharecode() {
    var m = new RegExp('[?&]sharecode=([^&#]+)').exec(location.search);
    if (m) { try { localStorage.setItem('kk_sc', m[1]); } catch (e) {} return m[1]; }
    if (window.KK_SHARECODE) return window.KK_SHARECODE;
    var saved = '';
    try { saved = localStorage.getItem('kk_sc') || ''; } catch (e) {}
    return saved || 'GYGKUIROG5';
  }
  function withShare(u) {
    var sc = sharecode();
    if (!sc) return u;
    return u + (u.indexOf('?') >= 0 ? '&' : '?') + 'sharecode=' + encodeURIComponent(sc);
  }
  function pathOf(url) { try { return new URL(url, ORIGIN).pathname; } catch (e) { return url; } }
  // 統一 key：cache 入面係跨域完整 URL，但 refreshHave() 存落 st.have 嘅係 pathname。
  // 之前直接用 have[t.path]（完整 URL）查 → 永遠 miss → 每次 refresh 都重新下載全部。
  // 所有 lookup 一律先經 keyOf() 轉做 pathname，先可以對得上。
  function keyOf(p) { return pathOf(p); }

  function loadPlan() {
    try { return JSON.parse(localStorage.getItem(PLAN_KEY) || 'null'); } catch (e) { return null; }
  }
  function savePlan(p) {
    try { localStorage.setItem(PLAN_KEY, JSON.stringify(p)); } catch (e) {}
  }

  function openCache() {
    if (!('caches' in window)) return Promise.reject(new Error('此瀏覽器不支援離線儲存'));
    return caches.open(CACHE);
  }
  function refreshHave() {
    return openCache().then(function (c) { return c.keys(); }).then(function (keys) {
      var s = {}, pages = {};
      keys.forEach(function (r) {
        var pth = pathOf(r.url);
        if (pth.indexOf('/assets/tts_pages/') >= 0 || pth.indexOf('/assets/tts/') >= 0) s[pth] = 1;
        // 統計「已存頁數」：由檔名 _pNNN.mp3 取頁碼，頁級／段級都計得中
        var m = /_p(\d{3})(_b\d+)?\.mp3$/.exec(pth);
        if (m) pages[m[1]] = 1;
      });
      st.have = s;
      st.havePages = Object.keys(pages).length;
      return s;
    }).catch(function () { st.have = {}; st.havePages = 0; return {}; });
  }

  // 清單：優先「整頁清單」（pages_xx.txt），冇就回退舊「逐段清單」
  var listMode = {};

  function loadList(manual, lang) {
    var k = manual + '/' + lang;
    if (st.listCache[k]) return Promise.resolve(st.listCache[k]);
    var pg = ROOT + manual + '/audio/pages_' + lang + '.txt';
    return fetch(withShare(pg)).then(function (r) {
      if (r.ok) { listMode[k] = 'page'; return r.text(); }
      listMode[k] = 'seg';
      return fetch(withShare(ROOT + manual + '/audio/' + lang + '.txt')).then(function (r2) {
        if (!r2.ok) throw new Error(T('dl.listFail'));
        return r2.text();
      });
    }).then(function (t) {
      var arr = t.split('\n').map(function (x) { return x.trim(); }).filter(Boolean);
      st.listCache[k] = arr;
      return arr;
    });
  }

  function buildTasks(plan) {
    var jobs = [];
    (plan.manuals || []).forEach(function (m) {
      (plan.langs || []).forEach(function (l) {
        jobs.push({ manual: m, lang: l });
      });
    });
    return Promise.all(jobs.map(function (j) {
      return loadList(j.manual, j.lang).then(function (files) {
        var pm = listMode[j.manual + '/' + j.lang] === 'page';
        return files.map(function (f) {
          var rel = pm
            ? j.manual + '/assets/tts_pages/' + j.lang + '/' + f
            : j.manual + '/assets/tts/' + j.lang + '/' + f;
          // 音頻分離部署：按手冊分別指向音頻源站；同源部署沿用 ROOT
          var m = window.KK_AUDIO_MAP;
          var base = (m && m[j.manual])
            ? String(m[j.manual]).replace(/\/$/, '') + '/'
            : (window.KK_AUDIO_ORIGIN ? String(window.KK_AUDIO_ORIGIN).replace(/\/$/, '') + '/' : ROOT);
          return { path: base + rel, manual: j.manual, lang: j.lang };
        });
      });
    })).then(function (groups) {
      var all = [];
      groups.forEach(function (g) { all = all.concat(g); });
      return all;
    });
  }

  function estimateSize(plan) {
    var mb = 0;
    (plan.manuals || []).forEach(function (m) {
      (plan.langs || []).forEach(function (l) { mb += (SIZE[m] && SIZE[m][l]) || 80; });
    });
    return mb;
  }

  /* ---------- 下載核心 ---------- */
  function start() {
    if (st.running) return;
    if (navigator.storage && navigator.storage.persist) {
      try { navigator.storage.persist(); } catch (e) {}
    }
    var plan = st.plan = loadPlan();
    if (!plan || !plan.manuals || !plan.manuals.length) { showSheet(); return; }
    st.mode = 'run'; st.running = true; st.stop = false; st.done = 0; st.fail = 0;
    st.startedAt = Date.now();
    render(); showPill(true);

    refreshHave().then(function (have) {
      return buildTasks(plan).then(function (tasks) {
        var todo = tasks.filter(function (t) { return !have[keyOf(t.path)]; });
        st.total = todo.length;
        render();
        if (!todo.length) { finish(); return; }
        return pump(todo);
      });
    }).catch(function (e) {
      st.running = false; st.mode = 'error';
      st.errorMsg = e.message;
      render();
    });
  }

  function pump(todo, isRetry) {
    var idx = 0;
    var cacheP = openCache();
    var failed = [];

    function worker() {
      if (st.stop) return Promise.resolve();
      if (idx >= todo.length) return Promise.resolve();
      var t = todo[idx++];
      if (st.have && st.have[keyOf(t.path)]) { if (!isRetry) st.done++; tick(); return worker(); }
      // 用 query 標記（dl=1）而唔用自訂 header：自訂 header 會令跨域請求
      // 多觸發一次 CORS preflight（OPTIONS），每段都慢一個來回，實測拖慢幾倍。
      var dlUrl = withShare(t.path);
      dlUrl += (dlUrl.indexOf('?') >= 0 ? '&' : '?') + 'dl=1';
      return fetch(dlUrl, { cache: 'no-store' })
        .then(function (res) {
          if (!res || !res.ok) throw new Error('HTTP ' + (res ? res.status : '?'));
          return cacheP.then(function (c) {
            // key 一定要用「絕對化後的完整 URL」。
            // t.path 可能係相對（/aimee/assets/…）或絕對（音頻站 https://…），
            // 直接 ORIGIN + t.path 會拼出 "https://主站https://音頻站…" 嘅壞 key，
            // 令離線緩存永遠 match 唔到 → 白下載。
            var abs;
            try { abs = new URL(t.path, ORIGIN).href; } catch (e) { abs = t.path; }
            return c.put(new Request(abs), res.clone());
          });
        })
        .then(function () {
          if (st.have) st.have[keyOf(t.path)] = 1;
          if (!isRetry) st.done++;
          tick();
          return worker();
        })
        .catch(function () {
          failed.push(t);
          if (!isRetry) { st.fail++; st.done++; }
          tick();
          return worker();
        });
    }

    var n = Math.min(CONCURRENCY, todo.length);
    var ps = [];
    for (var i = 0; i < n; i++) ps.push(worker());
    return Promise.all(ps).then(function () {
      if (st.stop) { st.running = false; st.mode = 'paused'; render(); return; }
      // 失敗嘅自動重試一次（網絡差時好有用）
      if (failed.length && !isRetry) {
        return pump(failed, true);
      }
      finish();
    });
  }

  function tick() {
    if (saveTimer) return;
    saveTimer = setTimeout(function () {
      saveTimer = null;
      render();
    }, 250);
  }

  /* ---------- 文字內容預存（斷網都翻得頁） ---------- */
  function storeContent(abs, sp) {
    if (!('caches' in window)) return Promise.resolve(null);
    return fetch(abs + (sp || ''), { cache: 'no-store' }).then(function (r) {
      if (!r || !r.ok) return null;
      // key 用乾淨 URL（無 query），同 SW 的 ignoreSearch 匹配一致
      return caches.open('kk-content-v1').then(function (c) {
        return c.put(new Request(abs), r.clone());
      });
    }).catch(function () { return null; });
  }

  function prepContent(manuals) {
    var sp = sharecode() ? '?sharecode=' + encodeURIComponent(sharecode()) : '';
    var jobs = [];
    (manuals || []).forEach(function (m) {
      var base = ROOT + m + '/';
      var absBase = new URL(base, location.origin).href;
      jobs.push(
        fetch(absBase + 'manifest.json' + sp, { cache: 'no-store' })
          .then(function (r) { return r.ok ? r.json() : null; })
          .then(function (man) {
            if (!man || !man.chunks || !man.chunks.length) return [];
            // 並發 6，逐個存 chunk（每個幾十 KB）
            var list = man.chunks.slice();
            var ps = [];
            function worker() {
              if (!list.length) return Promise.resolve();
              var c = list.shift();
              var abs;
              try { abs = new URL(c.file, absBase).href; } catch (e) { return worker(); }
              return storeContent(abs, sp).then(worker);
            }
            for (var i = 0; i < 6; i++) ps.push(worker());
            return Promise.all(ps);
          })
          .catch(function () { return null; })
      );
    });
    return Promise.all(jobs);
  }

  function finish() {
    st.running = false;
    // 先把文字內容（chunk / manifest）存入永久快取，斷網都可以翻頁；
    // 再做一次 have 統計，令完成頁顯示「實際已存」而唔係「今次要下載」。
    st.mode = 'run';
    st.prep = true;
    render();
    prepContent(st.plan && st.plan.manuals)
      .then(refreshHave)
      .catch(function () {})
      .then(function () {
        st.prep = false;
        st.running = false; st.mode = 'done';
        var plan = loadPlan() || {};
        plan.completed = true;
        savePlan(plan);
        render(); showPill(false);
      });
  }

  function pause() {
    st.stop = true;
    st.mode = 'paused';
    setTimeout(function () { st.running = false; render(); }, 300);
  }

  /* ---------- UI ---------- */
  function ensureUI() {
    if ($('kk-mask')) return;
    var mask = document.createElement('div');
    mask.className = 'kk-mask hidden';
    mask.id = 'kk-mask';
    mask.innerHTML =
      '<div class="kk-sheet" role="dialog" aria-modal="true">' +
        '<div class="kk-sheet-head">' +
          '<span class="kk-dot"></span><span class="kk-t">' + T('dl.title') + '</span>' +
          '<button class="kk-x" id="kk-x" aria-label="關閉">✕</button>' +
        '</div>' +
        '<div class="kk-body" id="kk-body"></div>' +
      '</div>';
    document.body.appendChild(mask);
    mask.addEventListener('click', function (e) {
      if (e.target === mask) close();
    });
    $('kk-x').addEventListener('click', close);

    var pill = document.createElement('button');
    pill.className = 'kk-pill hidden';
    pill.id = 'kk-pill';
    pill.addEventListener('click', function () { showSheet(); });
    document.body.appendChild(pill);

    var toast = document.createElement('div');
    toast.className = 'kk-toast';
    toast.id = 'kk-toast';
    document.body.appendChild(toast);

    ui.mask = mask; ui.body = $('kk-body'); ui.pill = pill;
  }

  function showPill(on) {
    if (!ui.pill) return;
    ui.pill.classList.toggle('hidden', !on);
  }

  function showSheet() {
    ensureUI();
    ui.mask.classList.remove('hidden');
    if (st.mode === 'run' && st.running) { render(); return; }
    if (!loadPlan()) { st.mode = 'choose'; }
    else if (st.mode === 'idle') { st.mode = 'manage'; }
    render();
  }
  function open() {
    try { document.body.classList.add('kk-sheet-open'); } catch (e) {} showSheet(); }
  function close() { if (ui.mask) ui.mask.classList.add('hidden'); try { document.body.classList.remove('kk-sheet-open'); } catch (e) {} }

  function render() {
    ensureUI();
    var b = ui.body;
    if (!b) return;
    if (st.mode === 'choose') b.innerHTML = viewChoose();
    else if (st.mode === 'run') b.innerHTML = viewRun();
    else if (st.mode === 'paused') b.innerHTML = viewRun();
    else if (st.mode === 'done') b.innerHTML = viewDone();
    else if (st.mode === 'error') b.innerHTML = '<p class="kk-err">' + T('dl.errorTitle') + ' ' + (st.errorMsg || '') + '</p><div class="kk-btns"><button class="kk-btn ghost" onclick="KKOffline.close()">' + T('dl.close') + '</button></div>';
    else b.innerHTML = viewManage();
    bindBody();
    if (st.mode === 'paused') {
      var pb = $('kk-resume'); if (pb) pb.classList.remove('hidden');
    }
    if (st.running) showPill(true);
    if (ui.pill && st.running) {
      var pct = st.total ? Math.round(st.done / st.total * 100) : 0;
      ui.pill.innerHTML = '🎧 語音 ' + pct + '%<i style="width:' + pct + '%"></i>';
    }
  }

  function viewChoose() {
    var total = 0;
    // 預設只勾「你而家用緊嘅語言」——4 語全下載係單語嘅 4 倍時間，
    // 大部分情況下只需要聽一種，先下載最快嗰份，其餘隨時補。
    var curLang = 'yue';
    try { curLang = localStorage.getItem('kk_lang') || 'yue'; } catch (e) {}
    var rows = LANGS.map(function (l) {
      var on = (l[0] === curLang) ? ' checked' : '';
      return '<label class="kk-row"><input type="checkbox" class="kk-lang" value="' + l[0] + '"' + on + '>' +
        '<span class="kk-lname">' + l[1] + (l[0] === curLang ? ' ★' : '') + '</span>' +
        T('dl.langSize', { n: SIZE[MANUAL][l[0]] }) + '</span></label>';
    }).join('');
    var otherRow = '<label class="kk-row"><input type="checkbox" id="kk-other">' +
      T('dl.otherManual', { name: NAME[OTHER] }) +
      '+ ' + T('dl.langSize', { n: SIZE[OTHER].yue + SIZE[OTHER].zho + SIZE[OTHER].eng + SIZE[OTHER].vie }) + '</span></label>';
    return '' +
      T('dl.chooseTitle') +
      T('dl.chooseOnly') +
      '<div class="kk-list">' + rows + otherRow + '</div>' +
      '<div class="kk-sum" id="kk-sum">' + T('dl.selected', { n: SIZE[MANUAL][curLang] || SIZE[MANUAL].yue }) + '</div>' +
      T('dl.tip') +
      '<div class="kk-btns">' +
        '<button class="kk-btn primary" id="kk-start">' + T('dl.start') + '</button>' +
        '<button class="kk-btn ghost" onclick="KKOffline.close()">' + T('dl.later') + '</button>' +
      '</div>';
  }

  function viewRun() {
    if (st.prep) {
      return '<h3 class="kk-h">' + T('dl.prepTitle') + '</h3>' +
        '<div class="kk-big">✓<span>%</span></div>' +
        '<div class="kk-bar"><i style="width:100%"></i></div>' +
        '<div class="kk-stat">' + T('dl.prepDesc') + '</div>';
    }
    var pct = st.total ? Math.round(st.done / st.total * 100) : 0;
    var eta = '';
    if (st.done > 0) {
      var sec = (Date.now() - st.startedAt) / 1000;
      var left = Math.max(0, Math.round(sec / st.done * (st.total - st.done)));
      eta = left >= 60 ? T('dl.etaMin', { n: Math.round(left / 60) }) : T('dl.etaSec', { n: left });
    }
    var paused = st.mode === 'paused';
    return '' +
      '<h3 class="kk-h">' + (paused ? T('dl.paused') : T('dl.downloading')) + '</h3>' +
      '<div class="kk-big">' + pct + '<span>%</span></div>' +
      '<div class="kk-bar"><i style="width:' + pct + '%"></i></div>' +
      '<div class="kk-stat">' + T('dl.stat', { d: fmt(st.done), t: fmt(st.total), eta: (eta && !paused ? eta : '') }) +
        (st.fail ? T('dl.fail', { n: st.fail }) : '') + '</div>' +
      T('dl.tip') +
      '<div class="kk-btns">' +
        (paused
          ? '<button class="kk-btn primary" id="kk-resume">' + T('dl.resume') + '</button>'
          : '<button class="kk-btn ghost" id="kk-pause">' + T('dl.pause') + '</button>') +
        '<button class="kk-btn ghost" onclick="KKOffline.close()">' + T('dl.collapse') + '</button>' +
      '</div>';
  }

  function viewDone() {
    var have = st.havePages || (st.have ? Object.keys(st.have).length : 0);
    var extra = st.done > 0 ? '<p class="kk-tip">' + T('dl.doneNew', { n: fmt(st.done) }) + '</p>' : '';
    var warn = st.fail > 0 ? '<p class="kk-err">' + T('dl.doneFail', { n: fmt(st.fail) }) + '</p>' : '';
    return '' +
      '<h3 class="kk-h">' + T('dl.doneTitle') + '</h3>' +
      '<p class="kk-p">' + T('dl.doneDesc', { n: fmt(have) }) + '</p>' + extra + warn +
      '<div class="kk-btns">' +
        '<button class="kk-btn primary" onclick="KKOffline.close()">' + T('dl.finish') + '</button>' +
      '</div>' +
      '<p class="kk-tip"><a href="#" id="kk-clear2">' + T('dl.clear') + '</a></p>';
  }

  function viewManage() {
    var plan = loadPlan() || {};
    var have = st.havePages || (st.have ? Object.keys(st.have).length : 0);
    var planned = (plan.manuals || []).length && (plan.langs || []).length;
    return '' +
      T('dl.manageTitle') +
      '<p class="kk-p">' + T('dl.manageDesc', { n: fmt(have), plan: planned ? T('dl.managePlan', { manuals: (plan.manuals || []).map(function (m) { return NAME[m]; }).join('、'), langs: (plan.langs || []).map(function (l) { var n = ''; LANGS.forEach(function (x) { if (x[0] === l) n = x[1]; }); return n || l; }).join(' / ') }) : T('dl.manageNoPlan') }) + '</p>' +
      '<div class="kk-list">' +
        LANGS.map(function (l) {
          return '<div class="kk-row static"><span class="kk-lname">' + l[1] + '</span><span class="kk-lsize">' + T('dl.langSize', { n: SIZE[MANUAL][l[0]] }) + '</span></div>';
        }).join('') +
      '</div>' +
      '<div class="kk-btns">' +
        '<button class="kk-btn primary" id="kk-start">' + (planned ? T('dl.downloadMissing') : T('dl.downloadAll')) + '</button>' +
        '<button class="kk-btn ghost" id="kk-clear">' + T('dl.clear') + '</button>' +
      '</div>' +
      T('dl.clearTip');
  }

  function bindBody() {
    var b = ui.body;
    var startBtn = $('kk-start');
    if (startBtn) {
      startBtn.addEventListener('click', function () {
        if (st.mode === 'choose') {
          var langs = Array.prototype.slice.call(b.querySelectorAll('.kk-lang'))
            .filter(function (c) { return c.checked; }).map(function (c) { return c.value; });
          var manuals = [MANUAL];
          if ($('kk-other') && $('kk-other').checked) manuals.push(OTHER);
          if (!langs.length) { alert(T('dl.needLang')); return; }
          var plan = { manuals: manuals, langs: langs, asked: true, at: Date.now() };
          savePlan(plan);
        }
        st.mode = 'run';
        start();
      });
    }
    var clear = $('kk-clear') || $('kk-clear2');
    if (clear) {
      clear.addEventListener('click', function (e) {
        e.preventDefault();
        if (!confirm(T('dl.clearConfirm'))) return;
        caches.delete(CACHE).then(function () {
          st.have = {}; st.total = 0; st.done = 0;
          try { localStorage.removeItem(PLAN_KEY); } catch (err) {}
          st.mode = 'manage';
          render();
          alert(T('dl.cleared'));
        });
      });
    }
    var pauseBtn = $('kk-pause');
    if (pauseBtn) pauseBtn.addEventListener('click', pause);
    var resumeBtn = $('kk-resume');
    if (resumeBtn) resumeBtn.addEventListener('click', function () {
      st.mode = 'run'; st.stop = false; st.running = false; start();
    });
    if (st.mode === 'choose') {
      var recalc = function () {
        var langs = Array.prototype.slice.call(b.querySelectorAll('.kk-lang'))
          .filter(function (c) { return c.checked; }).map(function (c) { return c.value; });
        var mb = 0;
        langs.forEach(function (l) { mb += SIZE[MANUAL][l] || 80; });
        if ($('kk-other') && $('kk-other').checked) {
          langs.forEach(function (l) { mb += SIZE[OTHER][l] || 82; });
        }
        var sum = $('kk-sum');
        if (sum) sum.textContent = T('dl.selected', { n: mb });
      };
      Array.prototype.forEach.call(b.querySelectorAll('input'), function (c) {
        c.addEventListener('change', recalc);
      });
    }
  }

  /* ---------- 啟動 ---------- */
  function registerSW() {
    if (!('serviceWorker' in navigator)) return;
    if (location.protocol !== 'https:' && location.hostname !== 'localhost') return;
    var sc = sharecode();
    var url = ROOT + 'sw.js' + (sc ? '?sharecode=' + encodeURIComponent(sc) : '');
    function tryReg() {
      return navigator.serviceWorker.register(url, { scope: ROOT });
    }
    tryReg().catch(function () {
      setTimeout(function () { tryReg().catch(function () {}); }, 4000);
    });
  }

  function ready() {
    ensureUI();
    refreshHave().then(function () {
      var plan = loadPlan();
      if (!plan) {
        if (Object.keys(st.have).length === 0) {
          setTimeout(function () { if (!loadPlan()) { st.mode = 'choose'; showSheet(); } }, 1400);
        }
        return;
      }
      buildTasks(plan).then(function (tasks) {
        var miss = tasks.filter(function (t) { return !st.have[keyOf(t.path)]; });
        if (miss.length) {
          st.total = miss.length; st.done = 0; st.mode = 'run';
          start();
        } else {
          st.total = tasks.length; st.done = tasks.length; st.mode = 'idle';
        }
      });
    });
  }

  // 某個語言係唔係已經存咗（用 pathname 前綴判斷，唔使逐個 match）
  function langReady(manual, lang) {
    if (!st.have) return true;               // 未掃描過就唔阻止
    var pres = ['/' + manual + '/assets/tts_pages/' + lang + '/',
                '/' + manual + '/assets/tts/' + lang + '/'];
    for (var k in st.have) {
      for (var i = 0; i < pres.length; i++) { if (k.indexOf(pres[i]) === 0) return true; }
    }
    return false;
  }

  window.KKOffline = {
    open: open, close: close, ready: ready, start: start,
    langReady: langReady,
    repaint: function () { if (ui.mask && !ui.mask.classList.contains('hidden')) render(); },
    stats: function () { return st; }
  };

  registerSW();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ensureUI);
  else ensureUI();
})();
