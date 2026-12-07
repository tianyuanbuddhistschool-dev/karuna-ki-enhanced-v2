/* ============================================================
   KK Flow · 場景式語音引導引擎 v1.0
   設計：語音一步一步帶領，每步 = 語音 → 靜默期 → 自動下一步
   素材全部沿用原系統 L8/L11 逐段語音 + 符號圖，唔自己作內容
   加法式：全新檔案，唔郁任何 v8 核心
   ============================================================ */
(function () {
  'use strict';
  if (window.KK_FLOW_BOUND) return;
  window.KK_FLOW_BOUND = true;

  var $ = function (id) { return document.getElementById(id); };
  var scene = new URLSearchParams(location.search).get('s') || 'distance';
  var DATA_URL = scene === 'attunement' ? './flow-attunement.json' : './flow-distance.json';
  var THEME = {
    bg: '#0b0b0d', card: '#141417', line: 'rgba(212,175,55,.22)',
    gold: '#d4af37', gold2: '#f0d67a', ink: '#ececef', dim: '#9a9aa2'
  };

  var S = { steps: [], idx: 0, phase: 'idle', timer: null, endAt: 0, audio: null, bgm: null, bgmOn: true, started: false };

  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function fmt(s) { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
  function toast(msg) {
    var el = $('flow-toast');
    if (!el) { el = document.createElement('div'); el.id = 'flow-toast'; document.body.appendChild(el); }
    el.textContent = msg; el.classList.add('show');
    clearTimeout(toast._t); toast._t = setTimeout(function () { el.classList.remove('show'); }, 2000);
  }

  /* ---------- 載入場景資料 ---------- */
  fetch(DATA_URL).then(function (r) { return r.json(); }).then(function (d) {
    S.steps = d.steps || [];
    S.audio = $('flow-audio'); S.bgm = $('flow-bgm');
    S.bgm.src = d.bgm || 'https://karuna-ki-bgm-audio.pages.dev/assets/bgm_source_3.mp3?v=2';
    S.bgm.volume = 0.65;   /* BGM 檔已加大 6dB；此頁有人聲引導，BGM 保持 0.65 唔蓋住人聲 */
    document.title = (d.title || '語音引導') + ' · 場景式';
    $('flow-title').textContent = d.title || '語音引導';
    $('flow-meta').textContent = S.steps.length + ' 個步驟 · 約 ' + Math.round((d.total || 0) / 60) + ' 分鐘 · 粵語男聲';
    buildDots(); render(0); bind();
    // 預載第一步語音：入頁即開始下載，撳「開始」即刻播，唔使等
    if (S.steps.length) { S.audio.src = S.steps[0].audio; S.audio.load(); }
    // 第一次觸控即起 bgm（避免自動播放政策）
    var first = function () { if (S.bgmOn && S.bgm.paused) S.bgm.play().catch(function () {});
      document.removeEventListener('pointerdown', first); document.removeEventListener('touchstart', first); };
    document.addEventListener('pointerdown', first, { passive: true });
    document.addEventListener('touchstart', first, { passive: true });
  }).catch(function (e) {
    $('flow-title').textContent = '載入失敗';
    $('flow-meta').textContent = '無法讀取場景資料，請檢查網絡後重試。';
    console.error('KK Flow load error', e);
  });

  function buildDots() {
    var wrap = $('flow-dots'); wrap.innerHTML = '';
    S.steps.forEach(function (s, i) {
      var dot = document.createElement('button');
      dot.className = 'flow-dot'; dot.textContent = (i + 1);
      dot.title = s.name; dot.onclick = function () { go(i, true); };
      wrap.appendChild(dot);
    });
  }

  // JSON key → 實際圖檔名（少數 key 同檔名唔一致）
  var IMG_ALIAS = { usui_daikomyo: 'usui_dai_ko_myo', fire_serpent: 'fire_serpent', sha: 'zonar' };

  function render(i) {
    var s = S.steps[i]; if (!s) return;
    $('flow-step-no').textContent = '步驟 ' + (i + 1) + ' / ' + S.steps.length;
    $('flow-step-name').textContent = s.name;
    $('flow-text').textContent = s.text;
    // 符号图
    var sym = $('flow-symbols'); sym.innerHTML = '';
    (s.symbols || []).forEach(function (k) {
      var box = document.createElement('div'); box.className = 'flow-sym';
      var imgFile = IMG_ALIAS[k] || k;
      var img = document.createElement('img'); img.src = './assets/symbols/' + imgFile + '.png'; img.alt = k;
      var cap = document.createElement('span'); cap.textContent = SYM_CN[k] || k;
      box.appendChild(img); box.appendChild(cap); sym.appendChild(box);
    });
    if (!(s.symbols || []).length) {
      var tip = document.createElement('div'); tip.className = 'flow-sym-empty';
      tip.textContent = '呢一步跟住語音做就可以'; sym.appendChild(tip);
    }
    // 进度点
    Array.prototype.forEach.call($('flow-dots').children, function (d, j) {
      d.className = 'flow-dot' + (j === i ? ' now' : '') + (j < i ? ' done' : '');
    });
    $('flow-progress').style.width = ((i + 1) / S.steps.length * 100) + '%';
    updateWaitLabel(s.wait);
  }

  var SYM_CN = {
    zonar:'索納 · 無限', halu:'哈魯 · 愛與真', harth:'哈斯 · 慈悲流動', rama:'拉瑪 · 扎根',
    gnosa:'格納薩 · 智慧眼', shanti:'尚蒂 · 平安', iava:'依瓦 · 平衡四元素', kriya:'克里亞 · Cho Ku Rei',
    om:'唵 · 封場', fserpent:'火蛇 · 打通中脈', daikomyo:'大光明 · 接光', dumo:'Dumo · 剔除',
    usui_daikomyo:'大光明 · 臼井', raku:'瀉 · 斷場', fire_serpent:'火蛇', sha:'Sha · 通道'
  };

  function updateWaitLabel(sec) {
    var el = $('flow-wait-label');
    if (!sec || sec <= 0) { el.textContent = '語音完畢即進入下一步'; return; }
    el.textContent = '靜默 ' + sec + ' 秒 · 跟住語音做';
  }

  function clearTimer() { if (S.timer) { clearInterval(S.timer); S.timer = null; } }

  function go(i, autoplay) {
    if (i < 0 || i >= S.steps.length) { finish(); return; }
    clearTimer(); S.idx = i; var s = S.steps[i];
    render(i);
    S.audio.pause(); S.audio.src = s.audio; S.audio.load();
    if (S.bgmOn && S.bgm.paused) S.bgm.play().catch(function () {});
    if (autoplay) {
      S.started = true;
      var p = S.audio.play();
      if (p && p.catch) p.catch(function () { S.phase = 'paused'; setBtn('繼續'); toast('撳「繼續」開始'); });
      S.phase = 'voice'; setBtn('暫停');
    } else { S.phase = 'paused'; setBtn('繼續'); }
  }

  // 語音完 → 靜默倒數 → 自動下一步
  function onAudioEnd() {
    if (S.phase !== 'voice') return;
    var wait = S.steps[S.idx].wait || 0;
    if (wait <= 0) { next(); return; }
    S.phase = 'wait'; S.endAt = Date.now() + wait * 1000;
    setBtn('暫停');
    clearTimer();
    S.timer = setInterval(function () {
      var left = Math.max(0, Math.ceil((S.endAt - Date.now()) / 1000));
      $('flow-countdown').textContent = left > 0 ? fmt(left) : '';
      $('flow-wait-label').textContent = '靜默中 · ' + left + ' 秒 · 跟住語音做';
      if (left <= 0) { clearTimer(); $('flow-countdown').textContent = ''; next(); }
    }, 250);
  }

  function next() { clearTimer(); go(S.idx + 1, true); }
  function prev() { clearTimer(); go(S.idx - 1, true); }

  function setBtn(t) { $('flow-play').textContent = t; }

  function toggle() {
    if (!S.started) { go(0, true); return; }
    if (S.phase === 'paused') {
      if (S.phasePausedAt === 'wait') {
        S.phase = 'wait'; S.endAt = Date.now() + (S.waitLeft || 0) * 1000;
        S.timer = setInterval(function () {
          var left = Math.max(0, Math.ceil((S.endAt - Date.now()) / 1000));
          S.waitLeft = left;
          $('flow-countdown').textContent = left > 0 ? fmt(left) : '';
          $('flow-wait-label').textContent = '靜默中 · ' + left + ' 秒';
          if (left <= 0) { clearTimer(); next(); }
        }, 250);
        setBtn('暫停');
      } else { S.audio.play().catch(function () {}); S.phase = 'voice'; setBtn('暫停'); }
    } else {
      S.phasePausedAt = S.phase;
      if (S.phase === 'voice') S.waitLeft = 0;
      else if (S.phase === 'wait') S.waitLeft = Math.max(0, Math.ceil((S.endAt - Date.now()) / 1000));
      S.audio.pause(); clearTimer(); S.phase = 'paused'; setBtn('繼續');
    }
  }

  function finish() {
    clearTimer(); S.audio.pause();
    if (S.bgmOn) S.bgm.pause();
    $('flow-done').classList.add('show');
    try { localStorage.setItem('kk_flow_done_' + scene, new Date().toISOString()); } catch (e) {}
  }

  function bind() {
    $('flow-play').onclick = toggle;
    $('flow-prev').onclick = function () { if (S.idx > 0) prev(); else toast('已經係第一步'); };
    $('flow-next').onclick = function () { if (S.idx < S.steps.length - 1) next(); else finish(); };
    $('flow-restart').onclick = function () { $('flow-done').classList.remove('show'); go(0, true); toast('由第一步重新開始'); };
    $('flow-again').onclick = function () { $('flow-done').classList.remove('show'); go(0, true); };
    $('flow-done-close').onclick = function () { $('flow-done').classList.remove('show'); };
    $('flow-bgm-btn').onclick = function () {
      S.bgmOn = !S.bgmOn; this.classList.toggle('on', S.bgmOn);
      this.textContent = S.bgmOn ? '神聖本源' : '靜音';
      if (S.bgmOn) S.bgm.play().catch(function () {}); else S.bgm.pause();
    };
    S.audio.addEventListener('ended', onAudioEnd);
    document.addEventListener('keydown', function (e) {
      if (e.code === 'Space') { e.preventDefault(); toggle(); }
      if (e.code === 'ArrowRight') next();
      if (e.code === 'ArrowLeft') prev();
    });
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState !== 'visible') return;
      // eback from background: resync if waiting
      if (S.phase === 'wait' && S.endAt && Date.now() >= S.endAt) { clearTimer(); next(); }
    });
  }
})();
