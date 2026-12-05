// 測試新 Worker 的書籤 / 學習進度端點（真實註冊 → 操作 → 驗證）
const API = 'https://karuna-sync.tianyuanbuddhistschool.workers.dev';

(async () => {
  const results = [];
  function check(name, pass, detail) {
    results.push(pass);
    console.log((pass ? 'PASS' : 'FAIL') + ' | ' + name + ' | ' + detail);
  }

  // 1. health
  {
    const r = await fetch(API + '/api/health');
    const j = await r.json();
    check('health 正常', r.status === 200 && j.ok === true, 'HTTP ' + r.status);
  }

  // 2. 未登入存取書籤 → 401
  {
    const r = await fetch(API + '/api/bookmarks');
    check('未登入讀書籤 401', r.status === 401, 'HTTP ' + r.status);
  }

  // 3. 註冊測試帳號
  const email = `test_bookmark_${Date.now()}@karuna.test`;
  const password = 'TestBookMark2026!';
  let token = '';
  {
    const r = await fetch(API + '/api/register', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, name: '測試' }),
    });
    const j = await r.json();
    token = j.token || '';
    check('註冊成功', r.status === 200 && !!token, 'HTTP ' + r.status + ' token=' + (token ? 'YES' : 'NO'));
  }
  if (!token) { console.log('無法取得 token，中止'); process.exit(1); }

  const auth = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token };

  // 4. 寫入書籤
  {
    const items = [
      { key: 'aimee|test_bm_1|1', manual: 'aimee', id: 'test_bm_1', page: 1, text: '書籤測試一', ts: Date.now() },
      { key: 'vincent|test_bm_2|5', manual: 'vincent', id: 'test_bm_2', page: 5, text: '書籤測試二', ts: Date.now() + 1 },
    ];
    const r = await fetch(API + '/api/bookmarks', { method: 'PUT', headers: auth, body: JSON.stringify({ bookmarks: items }) });
    const j = await r.json();
    check('批量寫入書籤 200', r.status === 200 && j.ok === true, 'HTTP ' + r.status + ' count=' + j.count);
  }

  // 5. 讀回書籤
  {
    const r = await fetch(API + '/api/bookmarks', { headers: auth });
    const j = await r.json();
    const list = j.bookmarks || [];
    check('讀回書籤數=2', list.length === 2, '數量=' + list.length);
    const hasAimee = list.some((b) => b.manual === 'aimee' && b.key === 'aimee|test_bm_1|1');
    const hasVincent = list.some((b) => b.manual === 'vincent' && b.key === 'vincent|test_bm_2|5');
    check('書籤 manual/key 正確', hasAimee && hasVincent, 'aimee=' + hasAimee + ' vincent=' + hasVincent);
  }

  // 6. 非法 manual → 400
  {
    const r = await fetch(API + '/api/bookmarks', {
      method: 'PUT', headers: auth,
      body: JSON.stringify({ bookmarks: [{ key: 'x|1|1', manual: 'hacker', id: 'x', page: 1, text: 'x', ts: 1 }] }),
    });
    check('非法 manual 400', r.status === 400, 'HTTP ' + r.status);
  }

  // 7. 頁碼超界 → 400
  {
    const r = await fetch(API + '/api/bookmarks', {
      method: 'PUT', headers: auth,
      body: JSON.stringify({ bookmarks: [{ key: 'x|1|1', manual: 'aimee', id: 'x', page: 9999, text: 'x', ts: 1 }] }),
    });
    check('頁碼超界 400', r.status === 400, 'HTTP ' + r.status);
  }

  // 8. 進度：讀 → 寫 → 讀
  {
    let r = await fetch(API + '/api/study', { headers: auth });
    let j = await r.json();
    check('學習進度初次讀取', r.status === 200 && j.ok === true, 'HTTP ' + r.status + ' data=' + JSON.stringify(j.study));

    const study = { aimee: { visited: { 3: 1, 7: 1 }, days: ['2026-12-05'], last: 7, first: Date.now() }, vincent: { visited: {}, days: [], last: 1, first: Date.now() } };
    r = await fetch(API + '/api/study', { method: 'PUT', headers: auth, body: JSON.stringify({ study }) });
    j = await r.json();
    check('寫入學習進度', r.status === 200 && j.ok === true, 'HTTP ' + r.status);

    r = await fetch(API + '/api/study', { headers: auth });
    j = await r.json();
    const ok = j.study && j.study.aimee && j.study.aimee.last === 7 && j.study.aimee.visited && j.study.aimee.visited['7'] === 1;
    check('讀回學習進度', !!ok, 'aimee=' + JSON.stringify(j.study && j.study.aimee));
  }

  // 9. 刪除書籤
  {
    const r = await fetch(API + '/api/bookmarks', { method: 'DELETE', headers: auth, body: JSON.stringify({ keys: ['aimee|test_bm_1|1'] }) });
    const j = await r.json();
    check('刪除書籤', r.status === 200 && j.deleted === 1, 'HTTP ' + r.status + ' deleted=' + j.deleted);

    const r2 = await fetch(API + '/api/bookmarks', { headers: auth });
    const j2 = await r2.json();
    check('刪除後剩 1 條', (j2.bookmarks || []).length === 1, '數量=' + (j2.bookmarks || []).length);
  }

  // 10. 另一個 session（另一個用戶）讀唔到
  {
    const email2 = `test_iso_${Date.now()}@karuna.test`;
    const r = await fetch(API + '/api/register', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: email2, password: 'TestIsoBook2026!', name: '隔離測試' }),
    });
    const j = await r.json();
    const r2 = await fetch(API + '/api/bookmarks', { headers: { Authorization: 'Bearer ' + j.token } });
    const j2 = await r2.json();
    check('其他用戶讀唔到書籤', (j2.bookmarks || []).length === 0, '數量=' + (j2.bookmarks || []).length);
  }

  const passed = results.filter(Boolean).length;
  console.log(`\n===== Worker API: ${passed}/${results.length} 通過 =====`);
  process.exit(passed === results.length ? 0 : 2);
})().catch((e) => { console.log('ERR', e.message, e.stack); process.exit(1); });
