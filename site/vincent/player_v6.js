/* Karuna Ki 教學系統 — 播放引擎 v6
   分段播放 / 全頁播放 / 暫停 / 停止 / 上一段 / 下一段 / 語速 / 自動接頁
   全部用預錄男聲 MP3；任何時候只會有一把聲。 */
(function () {
  'use strict';

  var LANGS = ['yue', 'zho', 'eng', 'vie'];
  var state = {
    lang: 'yue',
    mode: 'orig',            // orig | plain
    queue: [],
    index: -1,
    playing: false,
    paused: false,
    audio: null,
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
    return 'assets/tts/' + state.lang + '/' + f + '.mp3';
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
      try { a.onended = null; a.onerror = null; } catch (e) {}
      try { a.pause(); } catch (e) {}
      try { a.removeAttribute('src'); a.load(); } catch (e) {}
      state.audio = null;
    }
    if ('mediaSession' in navigator) {
      try { navigator.mediaSession.playbackState = 'none'; } catch (e) {}
    }
  }

  function mediaSession(item) {
    if (!('mediaSession' in navigator) || !item) return;
    try {
      navigator.mediaSession.metadata = new window.MediaMetadata({
        title: (item.text || '').slice(0, 60) || '語音導聽',
        artist: 'WIN神 慈悲靈氣',
        album: 'KARUNA KI · 四語教學'
      });
      navigator.mediaSession.playbackState = 'playing';
      navigator.mediaSession.setActionHandler('play', function () { resume(); });
      navigator.mediaSession.setActionHandler('pause', function () { pause(); });
      navigator.mediaSession.setActionHandler('previoustrack', function () { prev(); });
      navigator.mediaSession.setActionHandler('nexttrack', function () { next(); });
      navigator.mediaSession.setActionHandler('stop', function () { stop(); });
    } catch (e) {}
  }

  function playCurrent() {
    if (!state.playing) return;
    var item = state.queue[state.index];
    if (!item) { finish(); return; }
    setActive(item.el);
    emit();

    var url = mp3Url(item);
    if (!url) { setTimeout(next, 200); return; }
    if (window.KK_SHARECODE) {
      url += (url.indexOf('?') >= 0 ? '&' : '?') + 'sharecode=' + encodeURIComponent(window.KK_SHARECODE);
    }
    cancel();
    var my = state.token;
    var audio = new Audio(url);
    state.audio = audio;
    audio.preload = 'auto';
    audio.playbackRate = state.speed;
    audio.onended = function () { if (my === state.token && state.playing) next(); };
    audio.onerror = function () {
      if (my === state.token && state.playing) setTimeout(next, 250);
    };
    var p = audio.play();
    if (p && p.catch) p.catch(function () { if (my === state.token && state.playing) setTimeout(next, 250); });
    mediaSession(item);
    emit();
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
    state.queue = state.queue.length ? state.queue : [];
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
