/* Karuna Ki 教學系統 — 播放引擎 v7（息屏／背景播放強化版）
   v6 基礎 + 以下強化：
   1) audio 元素放喺 DOM（playsinline / preload），唔再 new Audio()，
      Android Chrome 對「頁面內 audio + MediaSession」有背景播放豁免，鎖屏可繼續播。
   2) 下一段預載（double buffer），切段零延遲、減少息屏時被中斷機會。
   3) MediaSession 補 artwork + positionState（鎖屏見到封面同進度條）。
   4) 事件驅動切段（靠 audio 'ended'，唔靠 setTimeout），息屏降頻都唔會斷。
*/
(function () {
  'use strict';

  var LANGS = ['yue', 'zho', 'eng', 'vie'];
  var state = {
    lang: 'yue',
    mode: 'orig',
    queue: [],
    index: -1,
    playing: false,
    paused: false,
    audio: null,
    preload: null,
    token: 0,
    onState: null,
    onEnd: null,
    speed: 1
  };

  function emit() { if (state.onState) state.onState(getState()); }
  function getState() {
    return {
      lang: state.lang, mode: state.mode, playing: state.playing,
      paused: state.paused, index: state.index, total: state.queue.length,
      speed: state.speed, id: (state.queue[state.index] || {}).id || null,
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

  function mp3Url(item) {
    if (!item || !item.id) return null;
    var f = (state.mode === 'plain' ? 'p_' : '') + item.id;
    var u = 'assets/tts/' + state.lang + '/' + f + '.mp3';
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

  function cancel() {
    state.token++;
    if (state.audio) {
      var a = state.audio;
      try { a.onended = null; a.onerror = null; a.ontimeupdate = null; } catch (e) {}
      try { a.pause(); } catch (e) {}
      try { a.removeAttribute('src'); a.load(); } catch (e) {}
      // 元素保留喺 DOM 重用，避免愈堆愈多
    }
    if (state.preload) {
      var pp = state.preload;
      try { pp.oncanplaythrough = null; pp.removeAttribute('src'); pp.load(); } catch (e) {}
      try { if (pp.parentNode) pp.parentNode.removeChild(pp); } catch (e) {}
      state.preload = null;
    }
    if ('mediaSession' in navigator) {
      try { navigator.mediaSession.playbackState = 'none'; } catch (e) {}
    }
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
        title: (item.text || '').slice(0, 60) || '語音導聽',
        artist: 'WIN神 慈悲靈氣',
        album: 'KARUNA KI · 四語教學',
        artwork: ARTWORK
      });
      navigator.mediaSession.playbackState = 'playing';
      navigator.mediaSession.setActionHandler('play', function () { resume(); });
      navigator.mediaSession.setActionHandler('pause', function () { pause(); });
      navigator.mediaSession.setActionHandler('previoustrack', function () { prev(); });
      navigator.mediaSession.setActionHandler('nexttrack', function () { next(); });
      navigator.mediaSession.setActionHandler('stop', function () { stop(); });
      if (navigator.mediaSession.setPositionState && dur && isFinite(dur)) {
        try {
          navigator.mediaSession.setPositionState({
            duration: dur, playbackRate: state.speed, position: 0
          });
        } catch (e) {}
      }
    } catch (e) {}
  }

  function makeAudio() {
    var a = document.createElement('audio');
    a.id = 'kk-audio';
    a.preload = 'auto';
    a.playsInline = true;
    a.setAttribute('playsinline', '');
    a.setAttribute('webkit-playsinline', '');
    a.crossOrigin = 'anonymous';
    return a;
  }

  function ensureAudio() {
    if (state.audio && state.audio.parentNode) return state.audio;
    var a = makeAudio();
    (document.body || document.documentElement).appendChild(a);
    state.audio = a;
    return a;
  }

  function preloadNext() {
    var nxt = state.queue[state.index + 1];
    if (!nxt) { if (state.preload) { try { state.preload.removeAttribute('src'); } catch (e) {} state.preload = null; } return; }
    var url = mp3Url(nxt);
    if (!url) return;
    if (!state.preload) {
      var p = document.createElement('audio');
      p.preload = 'auto';
      p.playsInline = true;
      p.setAttribute('playsinline', '');
      (document.body || document.documentElement).appendChild(p);
      state.preload = p;
    }
    try { state.preload.src = url; state.preload.load(); } catch (e) {}
  }

  function playCurrent() {
    if (!state.playing) return;
    var item = state.queue[state.index];
    if (!item) { finish(); return; }
    setActive(item.el);
    emit();

    var url = mp3Url(item);
    if (!url) { setTimeout(next, 200); return; }

    // 有預載就用預載個（切段零延遲），否則用主 audio
    var usePreload = false;
    if (state.preload && state.preload.src && state.preload.src.indexOf(url.split('?')[0]) >= 0) {
      usePreload = true;
    }
    if (usePreload) {
      var pa = state.preload;
      var oldMain = state.audio;
      state.preload = null;
      state.token++;
      var myPre = state.token;
      state.audio = pa;
      pa.playbackRate = state.speed;
      pa.onended = function () { if (myPre === state.token && state.playing) next(); };
      pa.onerror = function () { if (myPre === state.token && state.playing) setTimeout(next, 200); };
      pa.ontimeupdate = function () { syncPosition(pa); };
      var pp = pa.play();
      if (pp && pp.catch) pp.catch(function () { if (myPre === state.token) setTimeout(next, 200); });
      mediaSession(item, pa.duration);
      preloadNext();
      // 舊嗰個 audio 已經播完，移走 DOM 免愈積愈多
      if (oldMain && oldMain !== pa && oldMain.parentNode) {
        try { oldMain.removeAttribute('src'); oldMain.load(); } catch (e) {}
        try { oldMain.parentNode.removeChild(oldMain); } catch (e) {}
      }
      emit();
      return;
    }

    cancel();
    var my = state.token;
    var audio = ensureAudio();
    audio.playbackRate = state.speed;
    audio.src = url;
    audio.onended = function () { if (my === state.token && state.playing) next(); };
    audio.onerror = function () { if (my === state.token && state.playing) setTimeout(next, 200); };
    audio.ontimeupdate = function () { syncPosition(audio); };
    var p = audio.play();
    if (p && p.catch) p.catch(function () { if (my === state.token && state.playing) setTimeout(next, 200); });
    mediaSession(item, audio.duration);
    preloadNext();
    emit();
  }

  function syncPosition(audio) {
    if (!('mediaSession' in navigator) || !navigator.mediaSession.setPositionState) return;
    try {
      if (audio.duration && isFinite(audio.duration)) {
        navigator.mediaSession.setPositionState({
          duration: audio.duration,
          playbackRate: state.speed,
          position: audio.currentTime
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
    cancel(); clearActive();
    state.playing = false; state.paused = false;
    emit();
    if (state.onEnd) state.onEnd();
  }
  function stop() {
    cancel(); clearActive();
    state.playing = false; state.paused = false;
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
    try {
      if (state.audio) { var p = state.audio.play(); if (p && p.catch) p.catch(function () {}); }
    } catch (e) {}
    state.paused = false;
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
    state.queue = (items || []).filter(function (x) { return x && x.text && String(x.text).trim(); });
    if (!state.queue.length) { emit(); return; }
    state.playing = true; state.paused = false;
    state.index = (startIdx === undefined ? 0 : Math.max(0, startIdx)) - 1;
    next();
  }
  function playOne(item) { playQueue([item], 0); }
  function playPage(items) { playQueue(items, 0); }

  window.KARUNA_PLAYER = {
    LANGS: LANGS,
    getState: getState,
    setLang: setLang, setMode: setMode, setSpeed: setSpeed,
    playOne: playOne, playPage: playPage, playQueue: playQueue,
    toggle: toggle, pause: pause, resume: resume, stop: stop, next: next, prev: prev,
    onStateChange: function (cb) { state.onState = cb; },
    onEnd: function (cb) { state.onEnd = cb; }
  };
})();
