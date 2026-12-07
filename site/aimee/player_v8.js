/* Karuna Ki 教學系統 — 播放引擎 v8（手機／息屏強化，重寫預載策略）
   v7 嘅問題：用「預載嘅另一個 audio 元素」去播下一段，該元素未經用戶手勢解鎖，
   iOS Safari 會拒絕 play() → 逐段被跳過，聽落就係「播唔到音」。
   v8 修法：
   1) 全程只用「同一個」audio 元素（第一次由用戶手勢解鎖，之後換 src 都沿用同一元素）。
   2) 預載改為「預熱」：只 fetch 一次令資源就緒，唔會另開新元素去播。
   3) 若系統仍然拒絕 play()（如 iOS 息屏／長時間背景後），顯示「▶ 繼續播放」浮動掣，
      用戶一撳就係手勢，即刻恢復。
   4) 保留 MediaSession（artwork + positionState + 播放控制）→ Android 息屏可續播。
*/
(function () {
  'use strict';

  var LANGS = ['yue', 'zho', 'eng', 'vie'];
  var state = {
    lang: 'yue', mode: 'orig', queue: [], index: -1,
    playing: false, paused: false, blocked: false,
    audio: null, token: 0, onState: null, onEnd: null, onError: null, onPageFail: null, speed: 1, pageFallback: false
  };

  function emit() { if (state.onState) state.onState(getState()); }
  function getState() {
    return {
      lang: state.lang, mode: state.mode, playing: state.playing,
      paused: state.paused, blocked: state.blocked, index: state.index,
      total: state.queue.length, speed: state.speed,
      id: (state.queue[state.index] || {}).id || null,
      time: state.audio ? state.audio.currentTime : 0,
      duration: state.audio ? (state.audio.duration || 0) : 0,
      src: state.audio ? state.audio.currentSrc : '',
      queue: state.queue.map(function (x) { return { id: x.id, text: x.text, page: x.page }; })
    };
  }
  function setLang(l) { if (LANGS.indexOf(l) < 0) return; stop(); state.lang = l; emit(); }
  function setMode(m) { if (m !== 'orig' && m !== 'plain') return; stop(); state.mode = m; emit(); }
  function setSpeed(s) {
    state.speed = s;
    try { if (state.audio) state.audio.playbackRate = s; } catch (e) {}
    emit();
  }

  function audioBase(manual) {
    // 音頻分離部署：按手冊指定音頻源站（絕對 URL）。同源部署唔設 → 回傳空字串。
    var m = window.KK_AUDIO_MAP;
    if (m && m[manual]) return String(m[manual]).replace(/\/$/, '') + '/';
    if (window.KK_AUDIO_ORIGIN) return String(window.KK_AUDIO_ORIGIN).replace(/\/$/, '') + '/';
    return '';
  }

  function mp3Url(item) {
    if (!item) return null;
    var manual = (window.MANUAL_ID === 'vincent') ? 'vincent' : 'aimee';
    var base = audioBase(manual);
    // 同源 → ''（用相對路徑，因為手冊頁喺 /aimee/ 或 /vincent/ 子目錄）
    // 跨域 → 'https://xxx/vincent/' 全絕對
    var root = base ? (base + manual + '/') : '';
    var u;

    // ★ 整頁檔：一頁一個 MP3（頁內唔再逐段切換，聽落連貫）
    if (item.pageFile) {
      var pn = (state.mode === 'plain' ? 'p_' : '') + item.pageFile + '.mp3';
      u = root + 'assets/tts_pages/' + state.lang + '/' + pn;
      if (window.KK_SHARECODE) {
        u += '?sharecode=' + encodeURIComponent(window.KK_SHARECODE);
      }
      return u;
    }

    if (!item.id) return null;
    var f = (state.mode === 'plain' ? 'p_' : '') + item.id;
    u = root + 'assets/tts/' + state.lang + '/' + f + '.mp3';
    if (window.KK_SHARECODE) {
      u += (u.indexOf('?') >= 0 ? '&' : '?') + 'sharecode=' + encodeURIComponent(window.KK_SHARECODE);
    }
    return u;
  }

  function clearActive() {
    Array.prototype.forEach.call(document.querySelectorAll('.para.speaking'), function (e) {
      e.classList.remove('speaking');
    });
  }
  function setActive(el) {
    clearActive();
    if (el) {
      el.classList.add('speaking');
      try { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) {}
    }
  }

  /* ---------- 唯一 audio 元素（用戶手勢解鎖後全程沿用） ---------- */
  function ensureAudio() {
    if (state.audio && state.audio.parentNode) return state.audio;
    var a = document.createElement('audio');
    a.id = 'kk-audio';
    a.preload = 'auto';
    a.playsInline = true;
    a.setAttribute('playsinline', '');
    a.setAttribute('webkit-playsinline', '');
    (document.body || document.documentElement).appendChild(a);
    state.audio = a;
    return a;
  }

  /* ---------- 預熱：只令資源就緒，唔會開新元素播 ---------- */
  function warm(url) {
    try {
      // 用純 GET（唔加自訂 header）：跨域 302 時自訂 header 會觸發 CORS preflight，
      // 而音頻源（workbuddy/R2）未必支援 OPTIONS，會產生 ERR_FAILED 噪音。
      fetch(url, { mode: 'no-cors', cache: 'force-cache' }).catch(function () {});
    } catch (e) {}
  }

  /* ---------- 系統拒絕播放時嘅救援掣 ---------- */
  function showResume() {
    if (document.getElementById('kk-resume-btn')) return;
    var b = document.createElement('button');
    b.id = 'kk-resume-btn';
    b.className = 'kk-resume-btn';
    b.textContent = T('audio.resumeFloat') || '▶ 繼續播放';
    b.addEventListener('click', function () {
      var a = state.audio;
      if (!a) return;
      var p = a.play();
      if (p && p.catch) p.catch(function () {});
      state.paused = false; state.blocked = false;
      hideResume();
      emit();
    });
    document.body.appendChild(b);
  }
  function hideResume() {
    var b = document.getElementById('kk-resume-btn');
    if (b && b.parentNode) b.parentNode.removeChild(b);
  }

  function T(k, v) {
    var I = window.KK_I18N;
    return I ? I.t(k, v) : '';
  }

  var ARTWORK = (function () {
    var base = (location.pathname.indexOf('/aimee/') >= 0 || location.pathname.indexOf('/vincent/') >= 0) ? '../' : '';
    return [
      { src: base + 'assets/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: base + 'assets/icon-512.png', sizes: '512x512', type: 'image/png' }
    ];
  })();

  function mediaSession(item, dur) {
    if (!('mediaSession' in navigator) || !item) return;
    try {
      navigator.mediaSession.metadata = new window.MediaMetadata({
        title: (item.text || '').slice(0, 60) || T('audio.title') || '語音導聽',
        artist: T('home.brand') || 'WIN神 慈悲靈氣',
        album: T('home.brandSub') || 'KARUNA KI · 四語教學',
        artwork: ARTWORK
      });
      navigator.mediaSession.playbackState = state.playing && !state.paused ? 'playing' : 'paused';
      navigator.mediaSession.setActionHandler('play', function () { resume(); });
      navigator.mediaSession.setActionHandler('pause', function () { pause(); });
      navigator.mediaSession.setActionHandler('previoustrack', function () { prev(); });
      navigator.mediaSession.setActionHandler('nexttrack', function () { next(); });
      navigator.mediaSession.setActionHandler('stop', function () { stop(); });
      if (navigator.mediaSession.setPositionState && dur && isFinite(dur)) {
        try {
          navigator.mediaSession.setPositionState({ duration: dur, playbackRate: state.speed, position: 0 });
        } catch (e) {}
      }
    } catch (e) {}
  }

  function cancel() {
    state.token++;
    if (state.audio) {
      var a = state.audio;
      try { a.onended = null; a.onerror = null; a.ontimeupdate = null; } catch (e) {}
      try { a.pause(); } catch (e) {}
      try { a.removeAttribute('src'); a.load(); } catch (e) {}
    }
    hideResume();
    if ('mediaSession' in navigator) {
      try { navigator.mediaSession.playbackState = 'none'; } catch (e) {}
    }
  }

  /* ★ 播完最後一段：保持「已暫停」嘅媒體會話，唔好清成 'none'。
     原因（2026-12-07 實測）：Android 一見 playbackState='none' 就會收走媒體通知，
     之後鎖屏／切去背景，系統就會回收成個 PWA —— 用戶見到「聽完之後個 app 消失咗」。
     其他佛音／真言類 app 播完都係停喺「已暫停」，所以一直留在背景等用戶自己關。
     呢度只 pause、保留音源同 metadata，通知會顯示「已暫停」，撳播放可以再聽。 */
  function holdSession() {
    state.token++;
    if (state.audio) {
      var a = state.audio;
      try { a.onended = null; a.onerror = null; a.ontimeupdate = null; } catch (e) {}
      try { a.pause(); } catch (e) {}
      // 唔 removeAttribute('src')、唔 load()：保留音源，媒體會話才唔會消失
    }
    hideResume();
    if ('mediaSession' in navigator) {
      try { navigator.mediaSession.playbackState = 'paused'; } catch (e) {}
      if (state.audio && isFinite(state.audio.duration) && state.audio.duration > 0) {
        try {
          navigator.mediaSession.setPositionState({
            duration: state.audio.duration,
            playbackRate: state.speed || 1,
            position: Math.min(state.audio.duration, Math.max(0, state.audio.currentTime || 0))
          });
        } catch (e) {}
      }
      // 播完後仍然可以撳通知上嘅「播放」由頭再聽
      try { navigator.mediaSession.setActionHandler('play', function () { toggle(); }); } catch (e) {}
    }
  }

  function playCurrent() {
    if (!state.playing) return;
    var item = state.queue[state.index];
    if (!item) { finish(); return; }
    setActive(item.el);
    emit();

    var url = mp3Url(item);
    if (!url) { setTimeout(next, 200); return; }

    cancel();
    var my = state.token;
    var audio = ensureAudio();
    audio.playbackRate = state.speed;
    audio.src = url;
    if (item.seek && item.seek > 1) {
      var sk = item.seek;
      var once = function () {
        audio.removeEventListener('loadedmetadata', once);
        try { audio.currentTime = sk; } catch (e) {}
      };
      audio.addEventListener('loadedmetadata', once);
    }
    audio.onended = function () { if (my === state.token && state.playing) { state.failStreak = 0; next(); } };
    audio.onerror = function () {
      if (my !== state.token || !state.playing) return;
      // 整頁檔缺失／損壞 → 交回前端用逐段檔補播，唔好靜音
      if (item.pageFile && !state.pageFallback) {
        state.pageFallback = true;
        var pcb = state.onPageFail;
        if (pcb) { try { pcb(item.page, state.mode); } catch (e) {} return; }
      }
      // 個別段損壞／漏下載 → 跳下一段；連續 3 段都失敗就當「真係冇得播」，
      // 停低並明確告知，唔好靜靜雞由頭跳到尾（用戶會以為系統壞咗）。
      state.failStreak = (state.failStreak || 0) + 1;
      if (state.failStreak >= 3) { onAudioGone(); return; }
      setTimeout(next, 280);
    };
    audio.onloadeddata = function () { state.failStreak = 0; };
    audio.ontimeupdate = function () { syncPosition(audio); };

    var p = audio.play();
    if (p && p.catch) {
      p.catch(function (err) {
        if (my !== state.token) return;
        // iOS 拒絕（未解鎖／息屏後）→ 顯示救援掣，等用戶一撳
        state.blocked = true; state.paused = true;
        showResume();
        emit();
      });
    }
    mediaSession(item, audio.duration);
    warm(url);
    warmNext();
    emit();
  }

  function onAudioGone() {
    var cb = state.onError;
    cancel(); clearActive();
    state.playing = false; state.paused = false; state.blocked = false;
    state.failStreak = 0;
    emit();
    if (cb) { try { cb(); } catch (e) {} }
  }

  function warmNext() {
    var nxt = state.queue[state.index + 1];
    if (!nxt) return;
    var u = mp3Url(nxt);
    if (u) warm(u);
  }

  function syncPosition(audio) {
    // 每秒推一次狀態（前端用來畫進度條 + 高亮目前段落）
    var now = Date.now();
    if (now - (state.lastEmit || 0) > 900) { state.lastEmit = now; emit(); }

    if (!('mediaSession' in navigator) || !navigator.mediaSession.setPositionState) return;
    try {
      if (audio.duration && isFinite(audio.duration)) {
        navigator.mediaSession.setPositionState({
          duration: audio.duration, playbackRate: state.speed, position: audio.currentTime
        });
      }
    } catch (e) {}
  }

  function next() {
    if (!state.playing) return;
    if (state.index + 1 < state.queue.length) { state.index++; playCurrent(); }
    else finish();
  }
  function prev() {
    if (!state.queue.length) return;
    if (state.index > 1) state.index -= 2; else state.index = -1;
    if (!state.playing) { state.playing = true; state.index = -1; }
    state.paused = false;
    next();
  }
  function finish() {
    holdSession(); clearActive();
    state.failStreak = 0;
    state.playing = false; state.paused = false; state.blocked = false;
    emit();
    if (state.onEnd) state.onEnd();
  }
  function stop() {
    cancel(); clearActive();
    state.failStreak = 0;
    state.playing = false; state.paused = false; state.blocked = false;
    state.index = -1;
    emit();
  }
  function pause() {
    if (!state.playing || state.paused) return;
    try { if (state.audio) state.audio.pause(); } catch (e) {}
    state.paused = true;
    if ('mediaSession' in navigator) { try { navigator.mediaSession.playbackState = 'paused'; } catch (e) {} }
    emit();
  }
  function resume() {
    if (!state.playing || !state.paused) { toggle(); return; }
    var a = state.audio;
    if (!a) { toggle(); return; }
    var p = a.play();
    if (p && p.catch) {
      p.catch(function () {
        state.blocked = true; showResume(); emit();
      });
    }
    state.paused = false; state.blocked = false;
    hideResume();
    if ('mediaSession' in navigator) { try { navigator.mediaSession.playbackState = 'playing'; } catch (e) {} }
    emit();
  }
  function toggle() {
    if (!state.playing) {
      if (state.queue.length) {
        state.playing = true; state.paused = false; state.index = -1; next();
      }
      return;
    }
    if (state.paused) resume(); else pause();
  }

  function playQueue(items, startIdx) {
    stop();
    state.pageFallback = false;
    state.queue = (items || []).filter(function (x) { return x && x.text && String(x.text).trim(); });
    if (!state.queue.length) { emit(); return; }
    state.playing = true; state.paused = false;
    state.index = (startIdx === undefined ? 0 : Math.max(0, startIdx)) - 1;
    next();
  }
  function playOne(item) { playQueue([item], 0); }
  function playPage(items) { playQueue(items, 0); }

  // 就地跳去整頁檔某個時間點（唔重新載入）
  function seekTo(sec) {
    var a = state.audio;
    if (!a) return false;
    try { a.currentTime = Math.max(0, sec || 0); return true; } catch (e) { return false; }
  }

  /* ★ 整頁播放：一頁一個 MP3，頁內唔再切段。
     opts.seek = 由第幾秒開始（用時間軸跳去某段），opts.label = 鎖屏顯示頁名。 */
  function playPageFile(page, opts) {
    var manual = (window.MANUAL_ID === 'vincent') ? 'vincent' : 'aimee';
    var n = ('00' + page).slice(-3);
    var item = {
      id: 'pg' + page, page: page, pageFile: manual + '_p' + n,
      text: (opts && opts.label) || ('P' + page),
      seek: (opts && opts.seek) || 0
    };
    playQueue([item], 0);
  }

  window.KARUNA_PLAYER = {
    LANGS: LANGS,
    getState: getState,
    setLang: setLang, setMode: setMode, setSpeed: setSpeed,
    playOne: playOne, playPage: playPage, playQueue: playQueue,
    playPageFile: playPageFile,
    seekTo: seekTo,
    toggle: toggle, pause: pause, resume: resume, stop: stop, next: next, prev: prev,
    onStateChange: function (cb) { state.onState = cb; },
    onEnd: function (cb) { state.onEnd = cb; },
    onError: function (cb) { state.onError = cb; },
    onPageFail: function (cb) { state.onPageFail = cb; }
  };
})();
