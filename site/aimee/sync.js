/* Karuna Ki — 帳號與跨裝置進度同步（前端）
 * 零侵入：不改動 app_v8.js，用 localStorage 輪詢偵測換頁。
 * 任何錯誤都不影響播放（全部 try/catch 包住）。
 */
(function () {
  'use strict';

  var API = 'https://karuna-sync.tianyuanbuddhistschool.workers.dev';
  var TK = 'kk_tk';
  var UE = 'kk_ue';
  var MANUAL = (function () {
    if (window.MANUAL_ID) return window.MANUAL_ID;
    var p = location.pathname;
    if (p.indexOf('/vincent/') >= 0) return 'vincent';
    if (p.indexOf('/aimee/') >= 0) return 'aimee';
    return 'home';
  })();

  var T = {
    yue: {
      login: '登入', signup: '註冊', email: '電郵', pass: '密碼', pass2: '確認密碼', name: '稱呼（可留空）',
      doLogin: '登入', doSignup: '建立帳號', google: '用 Google 登入',
      logout: '登出', chpw: '更改密碼', oldp: '舊密碼', newp: '新密碼',
      synced: '☁ 已同步', syncing: '↻ 同步中…', off: '☁ 未登入',
      loggedIn: '已登入', syncOn: '跨裝置同步已開啟', noAcc: '未有帳號？', hasAcc: '已有帳號？',
      errMail: '電郵格式不正確', errPass: '密碼最少 8 位', errMatch: '兩次密碼不一致',
      okSignup: '帳號建立成功，已自動登入', okLogin: '登入成功', okChpw: '密碼已更改', okLogout: '已登出',
      pulled: '☁ 已同步到第 {n} 頁', needLogin: '請先登入', close: '關閉',
      syncHint: '登入後，你喺任何一部機聽到邊一頁，其他機都會自動接住。'
    },
    zho: {
      login: '登录', signup: '注册', email: '邮箱', pass: '密码', pass2: '确认密码', name: '称呼（可留空）',
      doLogin: '登录', doSignup: '建立账号', google: '用 Google 登录',
      logout: '退出', chpw: '修改密码', oldp: '旧密码', newp: '新密码',
      synced: '☁ 已同步', syncing: '↻ 同步中…', off: '☁ 未登录',
      loggedIn: '已登录', syncOn: '跨设备同步已开启', noAcc: '没有账号？', hasAcc: '已有账号？',
      errMail: '邮箱格式不正确', errPass: '密码最少 8 位', errMatch: '两次密码不一致',
      okSignup: '账号建立成功，已自动登录', okLogin: '登录成功', okChpw: '密码已修改', okLogout: '已退出',
      pulled: '☁ 已同步到第 {n} 页', needLogin: '请先登录', close: '关闭',
      syncHint: '登录后，你在任何一台设备听到哪一页，其他设备都会自动接上。'
    },
    eng: {
      login: 'Sign in', signup: 'Sign up', email: 'Email', pass: 'Password', pass2: 'Confirm password', name: 'Name (optional)',
      doLogin: 'Sign in', doSignup: 'Create account', google: 'Continue with Google',
      logout: 'Sign out', chpw: 'Change password', oldp: 'Current password', newp: 'New password',
      synced: '☁ Synced', syncing: '↻ Syncing…', off: '☁ Signed out',
      loggedIn: 'Signed in', syncOn: 'Cross-device sync is on', noAcc: 'No account yet?', hasAcc: 'Already have an account?',
      errMail: 'Invalid email', errPass: 'Password needs 8+ characters', errMatch: 'Passwords do not match',
      okSignup: 'Account created — signed in', okLogin: 'Signed in', okChpw: 'Password changed', okLogout: 'Signed out',
      pulled: '☁ Synced to page {n}', needLogin: 'Please sign in first', close: 'Close',
      syncHint: 'Once signed in, the page you reach on one device continues on every other device.'
    },
    vie: {
      login: 'Đăng nhập', signup: 'Đăng ký', email: 'Email', pass: 'Mật khẩu', pass2: 'Nhập lại mật khẩu', name: 'Tên (không bắt buộc)',
      doLogin: 'Đăng nhập', doSignup: 'Tạo tài khoản', google: 'Đăng nhập bằng Google',
      logout: 'Đăng xuất', chpw: 'Đổi mật khẩu', oldp: 'Mật khẩu cũ', newp: 'Mật khẩu mới',
      synced: '☁ Đã đồng bộ', syncing: '↻ Đang đồng bộ…', off: '☁ Chưa đăng nhập',
      loggedIn: 'Đã đăng nhập', syncOn: 'Đồng bộ nhiều thiết bị đang bật', noAcc: 'Chưa có tài khoản?', hasAcc: 'Đã có tài khoản?',
      errMail: 'Email không hợp lệ', errPass: 'Mật khẩu cần 8 ký tự', errMatch: 'Mật khẩu không khớp',
      okSignup: 'Đã tạo tài khoản', okLogin: 'Đăng nhập thành công', okChpw: 'Đã đổi mật khẩu', okLogout: 'Đã đăng xuất',
      pulled: '☁ Đã đồng bộ đến trang {n}', needLogin: 'Vui lòng đăng nhập', close: 'Đóng',
      syncHint: 'Sau khi đăng nhập, trang bạn nghe trên một máy sẽ tiếp tục trên mọi máy khác.'
    }
  };

  var lang = 'yue';
  function t(k, vars) {
    var d = T[lang] || T.yue;
    var s = d[k] || T.yue[k] || k;
    if (vars) Object.keys(vars).forEach(function (x) { s = s.replace('{' + x + '}', vars[x]); });
    return s;
  }
  function uiLang() {
    try {
      var l = localStorage.getItem('kk_lang');
      if (l && T[l]) return l;
    } catch (e) {}
    return 'yue';
  }

  var token = '';
  var email = '';
  var ready = false;

  function ls(k, v) {
    try {
      if (v === undefined) return localStorage.getItem(k);
      localStorage.setItem(k, v);
    } catch (e) {}
    return null;
  }

  function el(tag, cls, html) {
    var d = document.createElement(tag);
    if (cls) d.className = cls;
    if (html != null) d.innerHTML = html;
    return d;
  }

  /* ---------- 樣式（黑金，跟隨主題） ---------- */
  function injectCss() {
    if (document.getElementById('kk-sync-css')) return;
    var s = document.createElement('style');
    s.id = 'kk-sync-css';
    s.textContent = [
      '.kk-sync-btn{position:fixed;right:14px;bottom:96px;z-index:9000;display:flex;align-items:center;gap:6px;',
      'padding:9px 13px;border-radius:999px;border:1px solid var(--gold,#c9a227);background:rgba(10,10,11,.92);',
      'color:var(--gold,#e6c15a);font:600 13px/1 -apple-system,"PingFang HK","Microsoft JhengHei",sans-serif;',
      'cursor:pointer;-webkit-tap-highlight-color:transparent;box-shadow:0 2px 10px rgba(0,0,0,.35)}',
      '.kk-sync-btn.on{border-color:#3fa96a;color:#7fe0a3}',
      'body.kk-sheet-open .kk-sync-btn{display:none}',
      'body.has-mini .kk-sync-btn{bottom:158px;transform:scale(.92);opacity:.85}',
      'body.kk-home .kk-sync-btn{position:static;margin:22px auto 10px;width:max-content;padding:7px 12px;font-size:12px;opacity:.85;box-shadow:none}',
      '.kk-sync-mask{position:fixed;inset:0;z-index:9500;background:rgba(0,0,0,.72);display:flex;',
      'align-items:center;justify-content:center;padding:18px;backdrop-filter:blur(2px)}',
      '.kk-sync-card{width:100%;max-width:380px;max-height:86vh;overflow:auto;border-radius:16px;',
      'background:#0e0e10;border:1px solid rgba(201,162,39,.55);padding:20px;color:#f2eee2;',
      'font-family:-apple-system,"PingFang HK","Microsoft JhengHei",sans-serif}',
      '.kk-sync-card h3{margin:0 0 4px;font-size:16px;font-weight:600;color:#e6c15a}',
      '.kk-sync-card p.hint{margin:0 0 14px;font-size:12px;line-height:1.6;color:#a9a496}',
      '.kk-sync-card label{display:block;font-size:12px;color:#c8c3b4;margin:10px 0 4px}',
      '.kk-sync-card input{width:100%;box-sizing:border-box;padding:11px 12px;border-radius:9px;',
      'border:1px solid rgba(255,255,255,.16);background:#15151a;color:#f2eee2;font-size:14px;outline:none}',
      '.kk-sync-card input:focus{border-color:#c9a227}',
      '.kk-sync-card .row{display:flex;gap:9px;margin-top:16px}',
      '.kk-sync-card button{flex:1;padding:12px;border-radius:10px;border:1px solid rgba(201,162,39,.6);',
      'background:transparent;color:#e6c15a;font-size:14px;font-weight:600;cursor:pointer}',
      '.kk-sync-card button.primary{background:#c9a227;border-color:#c9a227;color:#171409}',
      '.kk-sync-card button.google{width:100%;margin-top:10px;background:#fff;border-color:#fff;color:#1f1f1f;display:flex;',
      'align-items:center;justify-content:center;gap:8px}',
      '.kk-sync-card .tabs{display:flex;gap:6px;margin:12px 0 4px;background:#15151a;padding:4px;border-radius:10px}',
      '.kk-sync-card .tabs button{background:transparent;border:none;color:#9a958a;font-size:13px;padding:9px 0}',
      '.kk-sync-card .tabs button.act{background:rgba(201,162,39,.16);color:#e6c15a;border-radius:7px}',
      '.kk-sync-card .msg{margin-top:12px;font-size:12.5px;line-height:1.5}',
      '.kk-sync-card .msg.err{color:#ef8f8f}.kk-sync-card .msg.ok{color:#7fe0a3}',
      '.kk-sync-card .who{font-size:13px;color:#f2eee2;margin:2px 0 10px;word-break:break-all}',
      '.kk-sync-card .badge{display:inline-block;padding:3px 9px;border-radius:999px;font-size:11px;',
      'background:rgba(63,169,106,.16);color:#7fe0a3;border:1px solid rgba(63,169,106,.4)}',
      '.kk-sync-close{position:absolute;top:10px;right:14px;background:none;border:none;color:#8b8677;font-size:22px;cursor:pointer}',
      '.kk-sync-wrap{position:relative}'
    ].join('');
    document.head.appendChild(s);
  }

  /* ---------- API ---------- */
  function api(path, opts) {
    opts = opts || {};
    var h = { 'Content-Type': 'application/json' };
    if (token) h.Authorization = 'Bearer ' + token;
    return fetch(API + path, {
      method: opts.method || 'GET',
      headers: h,
      body: opts.body ? JSON.stringify(opts.body) : undefined
    })
      .then(function (r) { return r.json().catch(function () { return { ok: false, error: 'bad json' }; }); })
      .catch(function () { return { ok: false, error: '網絡唔通' }; });
  }

  /* ---------- 進度同步 ---------- */
  function pageKey() { return 'kk_page_' + MANUAL; }
  function tsKey() { return 'kk_pgts_' + MANUAL; }

  function localPage() {
    return parseInt(ls(pageKey()) || '1', 10) || 1;
  }
  function localTs() {
    return parseInt(ls(tsKey()) || '0', 10) || 0;
  }

  var pushTimer = null;
  var lastPushed = 0;

  function schedulePush() {
    if (!token || MANUAL === 'home') return;
    if (pushTimer) clearTimeout(pushTimer);
    pushTimer = setTimeout(doPush, 2600);
  }

  function doPush() {
    if (!token || MANUAL === 'home') return;
    var p = localPage();
    if (p === lastPushed) return;
    setPill('syncing');
    var body = { manual: MANUAL, page: p };
    if (window.KARUNA_PLAYER && window.KARUNA_PLAYER.getState) {
      try {
        var s = window.KARUNA_PLAYER.getState();
        body.seg = s.index || 0;
        body.speed = s.speed || 1;
      } catch (e) {}
    }
    body.lang = uiLang();
    api('/api/progress', { method: 'PUT', body: body }).then(function (d) {
      if (d && d.ok) {
        lastPushed = p;
        ls(tsKey(), String(d.updated_at || Date.now()));
        setPill('synced');
      } else {
        setPill('off');
      }
    });
  }

  function pull(silent) {
    if (!token) return Promise.resolve();
    return api('/api/progress').then(function (d) {
      if (!d || !d.ok) {
        if (d && /登入/.test(d.error || '')) logoutLocal();
        return;
      }
      (d.progress || []).forEach(function (it) {
        if (!it || !it.manual) return;
        var k = 'kk_page_' + it.manual;
        var ts = 'kk_pgts_' + it.manual;
        var mine = parseInt(ls(ts) || '0', 10) || 0;
        if ((it.updated_at || 0) > mine) {
          ls(ts, String(it.updated_at));
          var prev = parseInt(ls(k) || '0', 10) || 0;
          ls(k, String(it.page || 1));
          if (it.manual === MANUAL && it.page && it.page !== prev) {
            if (!silent) toast(t('pulled', { n: it.page }));
            applyPageIfIdle(it.page);
          }
        }
      });
      setPill('synced');
    });
  }

  function applyPageIfIdle(p) {
    var playing = false;
    try {
      if (window.KARUNA_PLAYER && window.KARUNA_PLAYER.getState) playing = !!window.KARUNA_PLAYER.getState().playing;
    } catch (e) {}
    if (playing) return;
    // 以畫面實際顯示嘅頁碼為準（localStorage 可能已經被 pull 改咗）
    var shown = 0;
    try {
      var pn = document.getElementById('page-num');
      if (pn) {
        var mm = /\d+/.exec(String(pn.textContent));
        if (mm) shown = parseInt(mm[0], 10) || 0;
      }
    } catch (e) {}
    if (shown === p) return;
    var q = '';
    var m = /[?&]sharecode=([^&#]+)/.exec(location.search);
    if (m) q = '?sharecode=' + encodeURIComponent(m[1]) + '&page=' + p;
    else q = '?page=' + p;
    try { location.replace(location.pathname + q); } catch (e) {}
  }

  /* ---------- UI ---------- */
  var btn, panel, pillState = 'off';

  function setPill(state) {
    pillState = state;
    if (!btn) return;
    btn.textContent = state === 'synced' ? t('synced') : state === 'syncing' ? t('syncing') : t('off');
    btn.className = 'kk-sync-btn' + (state === 'synced' ? ' on' : '');
  }

  function toast(msg) {
    var d = el('div', '', msg);
    d.style.cssText =
      'position:fixed;left:50%;transform:translateX(-50%);bottom:150px;z-index:9600;background:rgba(10,10,11,.94);' +
      'color:#e6c15a;border:1px solid rgba(201,162,39,.6);padding:10px 16px;border-radius:999px;font:600 13px/1.4 ' +
      '-apple-system,"PingFang HK",sans-serif;box-shadow:0 4px 18px rgba(0,0,0,.5);max-width:86vw;text-align:center';
    document.body.appendChild(d);
    setTimeout(function () { d.style.opacity = '0'; d.style.transition = 'opacity .4s'; }, 1900);
    setTimeout(function () { d.remove(); }, 2400);
  }

  function closePanel() {
    if (panel) { panel.remove(); panel = null; }
  }

  function openPanel() {
    injectCss();
    closePanel();
    lang = uiLang();
    panel = el('div', 'kk-sync-mask');
    panel.addEventListener('click', function (e) { if (e.target === panel) closePanel(); });

    var card = el('div', 'kk-sync-card kk-sync-wrap');
    var x = el('button', 'kk-sync-close', '×');
    x.setAttribute('aria-label', t('close'));
    x.onclick = closePanel;
    card.appendChild(x);

    if (token) card.appendChild(renderAccount());
    else card.appendChild(renderAuth());

    panel.appendChild(card);
    document.body.appendChild(panel);
  }

  function renderAccount() {
    var f = document.createDocumentFragment();
    f.appendChild(el('h3', '', t('loggedIn')));
    var who = el('div', 'who', email || '');
    f.appendChild(who);
    var b = el('div', '', '<span class="badge">' + t('syncOn') + '</span>');
    b.style.marginBottom = '14px';
    f.appendChild(b);

    var lp = el('label', '', t('oldp'));
    var ip = el('input'); ip.type = 'password'; ip.autocomplete = 'current-password';
    var ln = el('label', '', t('newp'));
    var inew = el('input'); inew.type = 'password'; inew.autocomplete = 'new-password';
    var msg = el('div', 'msg', '');

    f.appendChild(el('h3', '', t('chpw')));
    f.appendChild(lp); f.appendChild(ip); f.appendChild(ln); f.appendChild(inew);

    var row = el('div', 'row');
    var ok = el('button', 'primary', t('chpw'));
    ok.onclick = function () {
      msg.className = 'msg';
      msg.textContent = '';
      if ((inew.value || '').length < 8) { msg.className = 'msg err'; msg.textContent = t('errPass'); return; }
      api('/api/password', { method: 'POST', body: { oldPassword: ip.value, newPassword: inew.value } }).then(function (d) {
        if (d.ok) { msg.className = 'msg ok'; msg.textContent = t('okChpw'); ip.value = ''; inew.value = ''; }
        else { msg.className = 'msg err'; msg.textContent = d.error || '失敗'; }
      });
    };
    var out = el('button', '', t('logout'));
    out.onclick = function () {
      api('/api/logout', { method: 'POST' }).then(function () {
        logoutLocal();
        closePanel();
        toast(t('okLogout'));
      });
    };
    row.appendChild(ok); row.appendChild(out);
    f.appendChild(row);
    f.appendChild(msg);
    return f;
  }

  function renderAuth() {
    var f = document.createDocumentFragment();
    f.appendChild(el('h3', '', t('login')));
    f.appendChild(el('p', 'hint', t('syncHint')));

    var tabs = el('div', 'tabs');
    var bLogin = el('button', 'act', t('login'));
    var bSign = el('button', '', t('signup'));
    tabs.appendChild(bLogin); tabs.appendChild(bSign);
    f.appendChild(tabs);

    var box = el('div');
    f.appendChild(box);

    var mode = 'login';
    function paint() {
      bLogin.className = mode === 'login' ? 'act' : '';
      bSign.className = mode === 'signup' ? 'act' : '';
      box.innerHTML = '';

      var lm = el('label', '', t('email'));
      var im = el('input'); im.type = 'email'; im.autocomplete = 'email'; im.inputMode = 'email';
      box.appendChild(lm); box.appendChild(im);

      if (mode === 'signup') {
        var lnm = el('label', '', t('name'));
        var inm = el('input'); inm.type = 'text'; inm.autocomplete = 'nickname';
        box.appendChild(lnm); box.appendChild(inm);
      }

      var lp = el('label', '', t('pass'));
      var ip = el('input'); ip.type = 'password';
      ip.autocomplete = mode === 'login' ? 'current-password' : 'new-password';
      box.appendChild(lp); box.appendChild(ip);

      var ip2 = null;
      if (mode === 'signup') {
        var lp2 = el('label', '', t('pass2'));
        ip2 = el('input'); ip2.type = 'password'; ip2.autocomplete = 'new-password';
        box.appendChild(lp2); box.appendChild(ip2);
      }

      var msg = el('div', 'msg', '');
      var row = el('div', 'row');
      var go = el('button', 'primary', mode === 'login' ? t('doLogin') : t('doSignup'));
      row.appendChild(go);
      box.appendChild(row);

      var gWrap = el('div');
      gWrap.style.marginTop = '10px';
      box.appendChild(gWrap);
      if (window.KK_GOOGLE_CLIENT_ID) mountGoogle(gWrap, msg);
      box.appendChild(msg);

      function submit() {
        msg.className = 'msg';
        msg.textContent = '';
        var mail = (im.value || '').trim();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(mail)) { msg.className = 'msg err'; msg.textContent = t('errMail'); return; }
        if ((ip.value || '').length < 8) { msg.className = 'msg err'; msg.textContent = t('errPass'); return; }
        if (mode === 'signup' && ip2 && ip.value !== ip2.value) { msg.className = 'msg err'; msg.textContent = t('errMatch'); return; }

        go.disabled = true;
        var path = mode === 'login' ? '/api/login' : '/api/register';
        var body = { email: mail, password: ip.value, device: navigator.userAgent.slice(0, 80) };
        if (mode === 'signup') body.name = (inm && inm.value || '').trim();

        api(path, { method: 'POST', body: body }).then(function (d) {
          go.disabled = false;
          if (d.ok && d.token) {
            token = d.token; email = d.user.email || mail;
            ls(TK, token); ls(UE, email);
            closePanel();
            toast(mode === 'login' ? t('okLogin') : t('okSignup'));
            setPill('synced');
            pull(false);
            schedulePush();
          } else {
            msg.className = 'msg err';
            msg.textContent = d.error || '失敗';
          }
        });
      }
      go.onclick = submit;
      ip.addEventListener('keydown', function (e) { if (e.key === 'Enter') submit(); });
      if (ip2) ip2.addEventListener('keydown', function (e) { if (e.key === 'Enter') submit(); });
    }

    bLogin.onclick = function () { mode = 'login'; paint(); };
    bSign.onclick = function () { mode = 'signup'; paint(); };
    paint();
    return f;
  }

  /* Google 一鍵登入（有 KK_GOOGLE_CLIENT_ID 才啟用） */
  function mountGoogle(container, msg) {
    var cid = window.KK_GOOGLE_CLIENT_ID || '';
    if (!/^[\w-]+\.apps\.googleusercontent\.com$/.test(cid)) return;

    function init() {
      try {
        google.accounts.id.initialize({
          client_id: cid,
          callback: function (resp) {
            if (!resp || !resp.credential) return;
            msg.className = 'msg';
            msg.textContent = '…';
            api('/api/google', {
              method: 'POST',
              body: { credential: resp.credential, device: navigator.userAgent.slice(0, 80) }
            }).then(function (d) {
              if (d.ok && d.token) {
                token = d.token;
                email = (d.user && d.user.email) || '';
                ls(TK, token);
                ls(UE, email);
                closePanel();
                toast(t('okLogin'));
                setPill('synced');
                pull(false);
                schedulePush();
              } else {
                msg.className = 'msg err';
                msg.textContent = (d && d.error) || 'Google 登入失敗';
              }
            });
          }
        });
        google.accounts.id.renderButton(container, {
          theme: 'filled_black',
          size: 'large',
          shape: 'pill',
          text: 'continue_with',
          logo_alignment: 'left',
          width: 300
        });
      } catch (e) {}
    }

    if (window.google && window.google.accounts && window.google.accounts.id) { init(); return; }
    if (window.__kkGisLoading) return;
    window.__kkGisLoading = true;
    var s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.defer = true;
    s.onload = init;
    document.head.appendChild(s);
  }

  function logoutLocal() {
    token = ''; email = '';
    try { localStorage.removeItem(TK); localStorage.removeItem(UE); } catch (e) {}
    setPill('off');
  }

  /* ---------- 啟動 ---------- */
  function boot() {
    injectCss();
    lang = uiLang();
    token = ls(TK) || '';
    email = ls(UE) || '';

    btn = el('button', 'kk-sync-btn');
    btn.type = 'button';
    btn.onclick = openPanel;
    document.body.appendChild(btn);
    setPill(token ? 'synced' : 'off');

    if (token) {
      pull(true);
      setInterval(function () { if (document.visibilityState === 'visible') pull(true); }, 60000);
      window.addEventListener('focus', function () { pull(true); });
    }

    // 換頁偵測：每 2.5 秒比較 localStorage，變了就準備推送
    var lastSeen = localPage();
    setInterval(function () {
      if (!token) return;
      var p = localPage();
      if (p !== lastSeen) { lastSeen = p; schedulePush(); }
    }, 2500);

    window.addEventListener('pagehide', function () { if (token && localPage() !== lastPushed) doPush(); });
    ready = true;
  }

  window.KKSync = {
    open: openPanel,
    pull: pull,
    push: doPush,
    get user() { return { email: email, signedIn: !!token }; }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
