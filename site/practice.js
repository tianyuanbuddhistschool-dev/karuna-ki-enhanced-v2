/* WIN神 無限靈氣 · 隨身練習
   連續播放引擎：講一段 → 靜默計時 → 自動接落去，全程唔需要觸控。
   設計原則：
   - 唔會自動關閉／刪任何嘢
   - 播完之後 mediaSession 保持 'paused'（唔設 'none'），避免手機回收 PWA
   - 屏幕亮着（Wake Lock），鎖屏照播
*/
(function () {
  'use strict';

  var LANG_LABEL = { yue: '粵語', zho: '國語', eng: 'English', vie: 'Tiếng Việt' };
  var LANG_SHORT = { yue: '粵', zho: '普', eng: 'EN', vie: 'VI' };
  var LANG_ORDER = ['yue', 'zho', 'eng', 'vie'];
  var LS_LANG = 'kk_practice_lang';
  var LS_LOOP = 'kk_practice_loop';

  var $ = function (id) { return document.getElementById(id); };
  var au = $('au'), bgm = $('bgm');
  var pickSec = $('pick'), playSec = $('play');
  var cardsEl = $('cards'), stage = $('stage');
  var pTxt = $('pTxt'), pStep = $('pStep'), pTitle = $('pTitle');
  var progBar = $('progBar'), bigIc = $('bigIc'), pHint = $('pHint');
  var safetyBox = $('safetyBox'), btnPause = $('btnPause');

  var D = null;
  var lang = 'yue';
  var cur = null;
  var idx = 0;
  var timer = null;
  var silenceLeft = 0;
  var silenceStart = 0;
  var paused = false;
  var active = false;          /* 播放畫面是否開住 */
  var wakeLock = null;
  var loopOn = true;

  try { lang = localStorage.getItem(LS_LANG) || 'yue'; } catch (e) {}
  if (LANG_ORDER.indexOf(lang) < 0) lang = 'yue';
  try { loopOn = (localStorage.getItem(LS_LOOP) || '1') === '1'; } catch (e) {}

  /* ---------------- 啟動 ---------------- */
  function boot() {
    fetch('practice.json', { cache: 'no-cache' })
      .then(function (r) { return r.json(); })
      .then(function (j) { D = j; renderLang(); renderCards(); prefetchOffline(); })
      .catch(function (e) {
        cardsEl.innerHTML = '<p style="color:#9aa0a8;text-align:center;line-height:1.8">載入失敗，請檢查網絡後重新載入。<br><small>' + e.message + '</small></p>';
      });
  }

  function renderLang() {
    var lb = $('langBtn'), pl = $('pLang');
    if (lb) lb.textContent = LANG_LABEL[lang];
    if (pl) pl.textContent = LANG_SHORT[lang];
  }

  var LEAD = {
    yue: '行住、搭住車、揸住車，或者坐低練呼吸法。<br>全程語音引導，唔需要睇屏幕、唔需要按掣。',
    zho: '行走、乘车、开车，或者坐着练呼吸法。<br>全程语音引导，不需要看屏幕、不需要按键。',
    eng: 'Walk, ride, drive — or sit and breathe.<br>Fully voice-guided: no screen, no buttons.',
    vie: 'Đi bộ, đi xe, lái xe — hoặc ngồi thở.<br>Hướng dẫn bằng giọng nói: không cần nhìn màn hình, không cần bấm.'
  };

  function renderCards() {
    var html = '';
    var lastGroup = null;
    D.scenes.forEach(function (s) {
      var g = s.group || 'scene';
      if (g !== lastGroup) {
        var lbl = (D.groupLabels && D.groupLabels[g]) ? D.groupLabels[g][lang] : '';
        if (lbl) html += '<div class="grp">' + esc(lbl) + '</div>';
        lastGroup = g;
      }
      var isCar = !!s.safety && s.loop === true;   /* 只有揸車版係循環播放 */
      var hasWarn = !!s.safety && !isCar;          /* 呼吸法等有安全須知但唔循環 */
      var mins = Math.round(estimate(s) / 60);
      var meta = isCar ? '⚠️ 安全版 · 循環播放'
        : hasWarn ? ('⚠️ 有安全須知 · 約 ' + mins + ' 分鐘')
          : ('約 ' + mins + ' 分鐘 · 免觸控');
      html += '<button class="card' + (isCar ? ' safety-flag' : (hasWarn ? ' warn-flag' : '')) + '" data-s="' + s.id + '">' +
        '<span class="ic">' + s.icon + '</span>' +
        '<span class="bd">' +
        '<span class="nm">' + esc(s.title[lang]) + '</span>' +
        '<span class="ds">' + esc(s.subtitle[lang]) + '</span>' +
        '<span class="meta">' + meta + '</span>' +
        '</span><span class="go">›</span></button>';
    });
    cardsEl.innerHTML = html;
    Array.prototype.forEach.call(cardsEl.querySelectorAll('.card'), function (b) {
      b.addEventListener('click', function () { start(b.getAttribute('data-s')); });
    });
    $('leadTxt').innerHTML = LEAD[lang] || LEAD.yue;
  }

  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  function estimate(s) {
    var chars = 0, sil = 0;
    s.segments.forEach(function (g) {
      chars += (g.text[lang] || '').length;
      sil += g.after || 0;
    });
    var perSec = (lang === 'eng' || lang === 'vie') ? 2.6 : 4.2;   /* 詞/字 每秒 */
    return chars / perSec + sil / 1000;
  }

  /* ---------------- 播放 ---------------- */
  function start(sceneId) {
    cur = null;
    for (var i = 0; i < D.scenes.length; i++) if (D.scenes[i].id === sceneId) cur = D.scenes[i];
    if (!cur) return;

    idx = 0; paused = false; active = true;
    if (offRunning) offRunning = false;      /* 一開播即停預取，唔爭頻寬 */
    if (offAbort) { try { offAbort.abort(); } catch (e) {} offAbort = null; }
    silenceLeft = 0;
    pickSec.classList.add('hidden');
    playSec.classList.remove('hidden');
    bigIc.textContent = cur.icon;
    pTitle.textContent = cur.title[lang];

    if (cur.safety) {
      safetyBox.textContent = cur.safety[lang];
      safetyBox.classList.remove('hidden');
    } else {
      safetyBox.classList.add('hidden');
    }

    bgm.src = D.bgm;
    bgm.loop = true;
    bgm.volume = cur.bgmDuck;
    bgm.play().catch(function () {});

    keepAwake();
    playSeg();
  }

  function audioSrc(g) {
    return D.audioBase + '/practice/' + lang + '/' + g.id + '.mp3';
  }

  function playSeg() {
    if (!active) return;
    var segs = cur.segments;
    if (idx >= segs.length) {
      if (cur.loop) { idx = 0; }
      else { finish(); return; }
    }
    var g = segs[idx];

    stage.classList.remove('silence');
    pTxt.textContent = g.text[lang];
    pStep.textContent = '第 ' + (idx + 1) + ' / ' + segs.length + ' 段';
    progBar.style.width = ((idx) / segs.length * 100).toFixed(1) + '%';
    pHint.textContent = cur.loop ? '循環播放 · 免觸控' : '免觸控 · 自動接落去';
    paused = false;
    btnPause.textContent = '❚❚';
    setState('playing');
    metaUpdate();

    au.src = audioSrc(g);
    var pr = au.play();
    if (pr && pr.catch) pr.catch(function () {
      /* 自動播放被擋（極少數情況）→ 提示按一下 */
      pHint.textContent = '請按一下暫停再繼續';
    });
  }

  function next() {
    clearTimer();
    idx++;
    playSeg();
  }

  function schedule(ms) {
    clearTimer();
    silenceLeft = ms || 0;
    if (silenceLeft > 0) {
      stage.classList.add('silence');
      silenceStart = Date.now();
      setState('paused');
      timer = setTimeout(next, silenceLeft);
    } else {
      next();
    }
  }

  function clearTimer() {
    if (timer) { clearTimeout(timer); timer = null; }
  }

  au.addEventListener('ended', function () {
    if (!active || paused) return;
    var g = cur.segments[idx];
    schedule(g.after || 0);
  });

  au.addEventListener('error', function () {
    /* 音檔有問題：跳過，唔會卡死 */
    if (!active) return;
    pHint.textContent = '音檔載入失敗，略過此段';
    setTimeout(function () { if (active && !paused) next(); }, 900);
  });

  /* ---------------- 控制 ---------------- */
  function togglePause() {
    if (!active) return;
    if (paused) {
      /* 繼續 */
      paused = false;
      btnPause.textContent = '❚❚';
      if (au.src && au.ended) {
        schedule(silenceLeft);
      } else if (au.src && au.currentTime < (au.duration || 1e9) - 0.15) {
        au.play().catch(function () {});
        setState('playing');
      } else {
        schedule(silenceLeft);
      }
    } else {
      /* 暫停 */
      paused = true;
      btnPause.textContent = '▶';
      if (!au.paused) au.pause();
      if (timer) {
        clearTimer();
        silenceLeft = Math.max(0, silenceLeft - (Date.now() - silenceStart));
      }
      setState('paused');
    }
  }

  function finish() {
    active = false;
    clearTimer();
    try { bgm.pause(); } catch (e) {}
    releaseWake();
    pTxt.textContent = (cur.loop ? '呢一輪完成，可以再開始。' : '練習完畢。');
    pStep.textContent = '完成';
    progBar.style.width = '100%';
    pHint.textContent = '可以按左上角返回，或者再開始一次';
    btnPause.textContent = '▶';
    paused = true;
    setState('paused');   /* ⚠️ 保持 paused，唔設 none */
  }

  /* ---------------- 離線預取（搭地鐵／行山冇網絡都用得） ----------------
     原則：先查 cache，命中即跳過 → 唔會重複下載（輝哥最介意嘅一件事）。
     四語全部預備（約 5MB），切語言都唔使等。播放中會暫停，唔搶頻寬。 */
  var offEl = $('offNote');
  var offTotal = 0, offHave = 0, offRunning = false, offDoneOnce = false, offAbort = null;

  function offMsg(txt, cls) {
    if (!offEl) return;
    offEl.textContent = txt;
    offEl.className = 'off-note' + (cls ? ' ' + cls : '');
  }

  /* 只預取「當前語言」+ BGM（約 6MB）。切語言時會自動補該語言，
     避免第一次就食 12MB 流量；用戶用一個語言就只下一個語言。 */
  function practiceUrls() {
    var urls = [], seen = {};
    D.scenes.forEach(function (s) {
      s.segments.forEach(function (seg) {
        var u = D.audioBase + '/practice/' + lang + '/' + seg.id + '.mp3';
        if (!seen[u]) { seen[u] = 1; urls.push(u); }
      });
    });
    if (D.bgm) urls.push(D.bgm);
    return urls;
  }

  function prefetchOffline() {
    if (!D || !('caches' in window) || offRunning) return;
    if (!navigator.onLine) {
      offMsg('而家冇網絡 — 已準備嘅音檔照樣播得。', 'warn');
      return;
    }
    var urls = practiceUrls();
    offTotal = urls.length; offHave = 0; offRunning = true;
    offMsg('準備離線音檔 0 / ' + offTotal + ' …');
    caches.open('kk-audio-v1').then(function (c) {
      var i = 0;
      function next() {
        if (!offRunning) return;
        if (active) {                       /* 播放中暫停，唔同播放爭頻寬 */
          offRunning = false;
          offMsg('離線準備暫停（播放中），返選擇畫面會自動繼續。');
          return;
        }
        if (i >= urls.length) {
          offRunning = false; offDoneOnce = true;
          offMsg('已可離線使用 ✓ ' + LANG_LABEL[lang] + ' 語音已備妥（切語言會自動補）。', 'ok');
          return;
        }
        var u = urls[i++];
        c.match(u, { ignoreSearch: true }).then(function (hit) {
          if (hit && !/text\/html/i.test(hit.headers.get('content-type') || '')) {
            offHave++; return tick();       /* 已有 → 跳過，絕不重下 */
          }
          var ac = new AbortController();
          offAbort = ac;
          return fetch(u, { mode: 'no-cors', signal: ac.signal, priority: 'low' }).then(function (res) {
            if (res && (res.status === 200 || res.type === 'opaque')) {
              return c.put(u, res.clone()).then(function () { offHave++; }).catch(function () {});
            }
          }).catch(function () {}).then(function () { if (offAbort === ac) offAbort = null; });
        }).catch(function () {}).then(tick);

        function tick() {
          if (!offRunning) return;
          if (offHave % 10 === 0 || i >= urls.length) {
            offMsg('準備離線音檔 ' + offHave + ' / ' + offTotal + ' …');
          }
          setTimeout(next, 25);
        }
      }
      next();
    }).catch(function () { offRunning = false; });
  }

  window.addEventListener('online', function () { setTimeout(prefetchOffline, 800); });

  /* 切語言：若之前已預取，補回新語言嘅音檔（唔會白等） */
  function restartPrefetchForLang() {
    if (!offDoneOnce && !offRunning) return;
    if (offAbort) { try { offAbort.abort(); } catch (e) {} offAbort = null; }
    offRunning = false; offDoneOnce = false;
    setTimeout(prefetchOffline, 800);
  }

  function stopAll() {
    active = false;
    clearTimer();
    try { au.pause(); au.removeAttribute('src'); au.load(); } catch (e) {}
    try { bgm.pause(); bgm.removeAttribute('src'); bgm.load(); } catch (e) {}
    releaseWake();
    if ('mediaSession' in navigator) {
      try { navigator.mediaSession.playbackState = 'none'; navigator.mediaSession.metadata = null; } catch (e) {}
    }
    paused = false; idx = 0;
    playSec.classList.add('hidden');
    pickSec.classList.remove('hidden');
    renderCards();
    if (!offDoneOnce) setTimeout(prefetchOffline, 600);
  }

  btnPause.addEventListener('click', togglePause);
  $('btnStop').addEventListener('click', stopAll);

  /* 語言切換（選擇畫面同播放畫面共用） */
  function cycleLang() {
    var i = LANG_ORDER.indexOf(lang);
    lang = LANG_ORDER[(i + 1) % LANG_ORDER.length];
    try { localStorage.setItem(LS_LANG, lang); } catch (e) {}
    renderLang();
    if (active) {
      au.pause();
      clearTimer();
      pTitle.textContent = cur.title[lang];
      if (cur.safety) safetyBox.textContent = cur.safety[lang];
      playSeg();
      restartPrefetchForLang();
    } else {
      renderCards();
      restartPrefetchForLang();
    }
  }
  $('langBtn').addEventListener('click', cycleLang);
  var pLangBtn = $('pLang');
  if (pLangBtn) pLangBtn.addEventListener('click', cycleLang);

  /* ---------------- 媒體會話 ---------------- */
  function metaUpdate() {
    if (!('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: cur.title[lang] + ' · 第 ' + (idx + 1) + ' 段',
        artist: 'WIN神 無限靈氣',
        album: '隨身練習',
        artwork: [
          { src: 'assets/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'assets/icon-192.png', sizes: '192x192', type: 'image/png' }
        ]
      });
    } catch (e) {}
  }

  function setState(s) {
    if (!('mediaSession' in navigator)) return;
    try { navigator.mediaSession.playbackState = s; } catch (e) {}
  }

  if ('mediaSession' in navigator) {
    try {
      navigator.mediaSession.setActionHandler('play', function () { if (paused) togglePause(); });
      navigator.mediaSession.setActionHandler('pause', function () { if (!paused) togglePause(); });
      navigator.mediaSession.setActionHandler('stop', function () { stopAll(); });
    } catch (e) {}
  }

  /* ---------------- 屏幕保持亮着 ---------------- */
  function keepAwake() {
    if (!('wakeLock' in navigator)) return;
    navigator.wakeLock.request('screen').then(function (wl) {
      wakeLock = wl;
      wl.addEventListener('release', function () { wakeLock = null; });
    }).catch(function () {});
  }
  function releaseWake() {
    try { if (wakeLock) wakeLock.release(); } catch (e) {}
    wakeLock = null;
  }
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible' && active) keepAwake();
  });

  /* ---------------- 防止下拉刷新 ---------------- */
  var tsY = 0;
  document.addEventListener('touchstart', function (e) {
    tsY = e.touches[0] ? e.touches[0].clientY : 0;
  }, { passive: true });
  document.addEventListener('touchmove', function (e) {
    if (!e.touches[0]) return;
    var dy = e.touches[0].clientY - tsY;
    var el = document.scrollingElement || document.documentElement;
    if (dy > 0 && el.scrollTop <= 0) e.preventDefault();
  }, { passive: false });

  boot();

  /* 對外狀態接口（供自動化驗證用，唔影響一般使用） */
  window.KKP = {
    info: function () {
      return {
        ready: !!D, scene: cur ? cur.id : null, idx: idx, total: cur ? cur.segments.length : 0,
        lang: lang, paused: paused, active: active, loop: cur ? cur.loop : null,
        auSrc: au.src || '', auTime: au.currentTime || 0, auPaused: au.paused, auEnded: au.ended,
        bgmVol: bgm.volume, bgmPaused: bgm.paused, bgmSrc: bgm.src || '',
        media: ('mediaSession' in navigator) ? navigator.mediaSession.playbackState : 'n/a',
        silence: stage.classList.contains('silence'),
        offTotal: offTotal, offHave: offHave, offRunning: offRunning, offDone: offDoneOnce
      };
    },
    prefetch: prefetchOffline,
    start: start, stop: stopAll, toggle: togglePause,
    setLang: function (l) {
      if (LANG_ORDER.indexOf(l) < 0) return;
      if (l === lang) { renderLang(); if (!active) renderCards(); return; }
      lang = l;
      try { localStorage.setItem(LS_LANG, lang); } catch (e) {}
      renderLang();
      if (!active) {
        renderCards();
        restartPrefetchForLang();
        return;
      }
      if (cur) {
        pTitle.textContent = cur.title[lang];
        if (cur.safety) safetyBox.textContent = cur.safety[lang];
      }
      restartPrefetchForLang();
    }
  };
})();
