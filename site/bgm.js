/* kk-bgm.js — 神聖本源（963Hz）全局背景音樂
   一打開即嘗試播放；若被瀏覽器阻擋，第一次觸碰畫面即開始。
   已接 Media Session：手機當佢係「音樂」，熄屏／鎖屏照樣繼續播。
   關閉 APP 前記住播放位置，下次打開接續。右下角有開關掣。 */
(function () {
  try {
    if (location.protocol === 'file:') return;
    var KEY = 'kk_bgm_on', POS = 'kk_bgm_pos';
    if (sessionStorage.getItem(KEY) === '0') return;   /* 用戶主動關過 */

    var a = document.createElement('audio');
    a.id = 'kk-bgm';
    a.src = 'https://karuna-ki-bgm-audio.pages.dev/assets/bgm_source_3.mp3?v=2';
    a.loop = true;
    a.preload = 'auto';
    a.volume = 1.0;      /* 檔案已加大 6dB（mean -18dB / peak -3.9dB），呢處唔再衰減 */
    a.setAttribute('playsinline', '');
    a.setAttribute('x-webkit-airplay', 'allow');
    a.setAttribute('disableRemotePlayback', '');        /* 避免被投屏搶走 */
    document.body.appendChild(a);

    var saved = parseFloat(sessionStorage.getItem(POS) || '0');
    if (saved > 0 && saved < 476) { try { a.currentTime = saved; } catch (e) {} }

    /* ---- Media Session：令系統當佢係音樂播放器 ---- */
    function md() {
      if (!('mediaSession' in navigator)) return;
      try {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: '神聖本源',
          artist: '慈悲靈氣 · 963Hz',
          album: '背景療癒音',
          artwork: [
            { src: '/assets/icon-192.png', sizes: '192x192', type: 'image/png' },
            { src: '/assets/icon-512.png', sizes: '512x512', type: 'image/png' }
          ]
        });
        navigator.mediaSession.setActionHandler('play', function () { play(); });
        navigator.mediaSession.setActionHandler('pause', function () { a.pause(); });
        navigator.mediaSession.setActionHandler('stop', function () {
          try { a.pause(); a.currentTime = 0; } catch (e) {}
        });
      } catch (e) {}
    }
    md();

    function state(s) {
      try { if ('mediaSession' in navigator) navigator.mediaSession.playbackState = s; } catch (e) {}
    }

    function play() {
      var p = a.play();
      if (p && p.then) p.then(function () { state('playing'); sync(); }).catch(function () {});
      else state('playing');
    }

    /* 鎖屏／通知列操作同網頁按鈕保持同步 */
    function sync() {
      if (!btn) return;
      if (a.paused) { btn.className = ''; btn.textContent = '靜音'; }
      else { btn.className = 'on'; btn.textContent = '神聖本源'; }
    }
    a.addEventListener('play', function () { state('playing'); sync(); });
    a.addEventListener('pause', function () { state('paused'); sync(); });

    play();                                            /* 先試自動播 */

    function first(e) {                                /* 被擋：第一次觸碰即播 */
      play();
      document.removeEventListener('pointerdown', first);
      document.removeEventListener('touchstart', first);
    }
    document.addEventListener('pointerdown', first, { passive: true });
    document.addEventListener('touchstart', first, { passive: true });

    setInterval(function () {
      try { sessionStorage.setItem(POS, String(a.currentTime)); } catch (e) {}
    }, 3000);

    var st = document.createElement('style');
    st.textContent =
      '#kk-bgm-btn{position:fixed;right:12px;bottom:calc(14px + env(safe-area-inset-bottom));z-index:60;' +
      'padding:7px 13px;border-radius:999px;font-size:11.5px;letter-spacing:.05em;font-family:inherit;' +
      'background:rgba(20,20,24,.86);color:#8a8a94;border:1px solid rgba(212,175,55,.32);' +
      'backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px)}' +
      '#kk-bgm-btn.on{color:#d4af37;border-color:rgba(212,175,55,.7);box-shadow:0 0 14px rgba(212,175,55,.16)}';
    document.head.appendChild(st);

    var btn = null;
    var b = document.createElement('button');
    b.id = 'kk-bgm-btn';
    b.type = 'button';
    b.textContent = '神聖本源';
    b.className = 'on';
    b.onclick = function (ev) {
      ev.stopPropagation();
      if (a.paused) {
        play();
        try { sessionStorage.setItem(KEY, '1'); } catch (e) {}
      } else {
        a.pause();
        try { sessionStorage.setItem(KEY, '0'); } catch (e) {}
      }
    };
    document.body.appendChild(b);
    btn = b;
    sync();
  } catch (e) {}
})();
