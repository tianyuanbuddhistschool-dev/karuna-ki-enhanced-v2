// Firestore 封鎖驗證：所有讀寫都應 403
const FB = 'https://firestore.googleapis.com/v1/projects/karuna-ki-enhanced-v2/databases/(default)/documents';
const KEY = 'AIzaSyDD9RH2d3SbRy12fiwhS5naZu63ZxMyc4Y';

(async () => {
  const results = [];
  function check(name, pass, detail) { results.push(pass); console.log((pass ? 'PASS' : 'FAIL') + ' | ' + name + ' | ' + detail); }

  const dev = '87fa3933187e4df8acd74322d5b72eb0';

  // 1. 讀自己路徑 → 403
  {
    const r = await fetch(`${FB}/users/${dev}/bookmarks?key=${KEY}`);
    check('讀 Firestore 403', r.status === 403, 'HTTP ' + r.status);
  }
  // 2. 寫 Firestore → 403
  {
    const r = await fetch(`${FB}/users/${dev}/bookmarks/x?key=${KEY}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields: { key: { stringValue: 'a|b|1' }, id: { stringValue: 'b' }, p: { integerValue: '1' }, text: { stringValue: 'x' }, ts: { integerValue: '1' } } }),
    });
    check('寫 Firestore 403', r.status === 403, 'HTTP ' + r.status);
  }
  // 3. 列舉根集合 → 403
  {
    const r = await fetch(`${FB}/users?key=${KEY}`);
    check('列舉 Firestore 403', r.status === 403, 'HTTP ' + r.status);
  }
  // 4. 不帶 key（無認證）→ 401/403
  {
    const r = await fetch(`${FB}/users/${dev}/bookmarks`);
    check('無 key 存取被拒', r.status === 401 || r.status === 403, 'HTTP ' + r.status);
  }

  const passed = results.filter(Boolean).length;
  console.log(`\n===== Firestore 封鎖: ${passed}/${results.length} 通過 =====`);
  process.exit(passed === results.length ? 0 : 2);
})().catch(e => { console.log('ERR', e.message); process.exit(1); });
