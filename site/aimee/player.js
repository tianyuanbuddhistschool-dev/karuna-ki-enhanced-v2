/* Karuna Ki 教學系統 — 播放引擎 v1
   需求：分段播放、全頁播放、暫停、停止；真 MP3 男聲；互斥（任何時候只一把聲）。
   完全獨立，不依賴舊慈悲靈氣系統。
*/
(function () {
  'use strict';

  var LANGS = ['yue', 'zho', 'eng', 'vie'];
  var state = {
    lang: 'yue',
    mode: 'orig',          // orig | plain
    queue: [],             // [{id, text, el, page}]
    index: -1,
    playing: false,
    paused: false,
    audio: null,
    token: 0,
    onState: null
  };
  var MIN = 800;

  function emit() { if (state.onState) state.onState(getState()); }
  function getState() {
    return {
      lang: state.lang, mode: state.mode, playing: state.playing,
      paused: state.paused, index: state.index, total: state.queue.length
    };
  }
  function setLang(l) { if (LANGS.indexOf(l) < 0) return; stop(); state.lang = l; emit(); }
  function setMode(m) { if (m !== 'orig' && m !== 'plain') return; stop(); state.mode = m; emit(); }

  function mp3Url(item) {
    if (!item || !item.id) return null;
    var map = window.TTS_INDEX && window.TTS_INDEX.map;
    if (!map) return null;
    // 白話：用 id|plain；原裝：用原文
    var key = state.mode === 'plain' ? (item.id + '|plain') : item.text;
    var entry = map[key];
    return entry ? entry[state.lang] : null;
  }

  function clearActive() {
    Array.prototype.forEach.call(document.querySelectorAll('.para.speaking'), function (e) {
      e.classList.remove('speaking');
    });
  }
  function setActive(el) {
    clearActive();
    if (el) { el.classList.add('speaking'); try { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) {} }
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
  }

  function playCurrent() {
    if (!state.playing) return;
    var item = state.queue[state.index];
    if (!item) { finish(); return; }
    setActive(item.el);
    emit();

    var url = mp3Url(item);
    if (url && window.KK_SHARECODE) {
      url += (url.indexOf('?') >= 0 ? '&' : '?') + 'sharecode=' + encodeURIComponent(window.KK_SHARECODE);
    }
    if (!url) {
      // 沒有 MP3：跳過（避免跌落系統合成女聲）
      console.warn('no mp3', item.id, state.lang, state.mode);
      setTimeout(next, 300);
      return;
    }
    cancel();
    var my = state.token;
    var audio = new Audio(url + (url.indexOf('?') >= 0 ? '&' : '?') + 'v=' + Date.now());
    state.audio = audio;
    audio.preload = 'auto';
    audio.onended = function () { if (my === state.token && state.playing) next(); };
    audio.onerror = function () { if (my === state.token && state.playing) setTimeout(next, 300); };
    var p = audio.play();
    if (p && p.catch) p.catch(function () { if (my === state.token) setTimeout(next, 300); });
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
    if (!state.playing) state.playing = true;
    state.paused = false;
    next();
  }
  function finish() {
    cancel(); clearActive();
    state.playing = false; state.paused = false;
    emit();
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
    state.paused = true; emit();
  }
  function resume() {
    if (!state.playing || !state.paused) return;
    try { if (state.audio) { var p = state.audio.play(); if (p && p.catch) p.catch(function () {}); } } catch (e) {}
    state.paused = false; emit();
  }
  function toggle() {
    if (!state.playing) { if (state.queue.length) { state.playing = true; state.paused = false; state.index = -1; next(); } return; }
    if (state.paused) resume(); else pause();
  }

  function playQueue(items, startIdx) {
    stop();
    state.queue = (items || []).filter(function (x) { return x && x.text && x.text.trim(); });
    if (!state.queue.length) { emit(); return; }
    state.playing = true; state.paused = false;
    state.index = (startIdx === undefined ? 0 : Math.max(0, startIdx)) - 1;
    next();
  }
  /** 播單段：傳入 {id,text,el,page} */
  function playOne(item) { playQueue([item], 0); }
  /** 播整頁：傳入該頁全部 items */
  function playPage(items) { playQueue(items, 0); }

  window.KARUNA_PLAYER = {
    LANGS: LANGS,
    getState: getState,
    setLang: setLang, setMode: setMode,
    playOne: playOne, playPage: playPage, playQueue: playQueue,
    toggle: toggle, pause: pause, resume: resume, stop: stop, next: next, prev: prev,
    onStateChange: function (cb) { state.onState = cb; }
  };
})();
