// Firestore 規則邊界實測：越界寫入 / 非法欄位 / 跨路徑
const FB = 'https://firestore.googleapis.com/v1/projects/karuna-ki-enhanced-v2/databases/(default)/documents';
const KEY = 'AIzaSyDD9RH2d3SbRy12fiwhS5naZu63ZxMyc4Y';
const DEV = '87fa3933187e4df8acd74322d5b72eb0';

(async () => {
  const results = [];
  function check(name, pass, detail) { results.push(pass); console.log((pass ? 'PASS' : 'FAIL') + ' | ' + name + ' | ' + detail); }

  // 1. 正常寫入（自己 deviceId，合法欄位）→ 應 200
  {
    const url = `${FB}/users/${DEV}/bookmarks/rule_ok_test?key=${KEY}`;
    const body = { fields: { key: { stringValue: 'aimee|rule_ok_test|1' }, id: { stringValue: 'rule_ok_test' }, p: { integerValue: '1' }, text: { stringValue: '規則測試' }, ts: { integerValue: String(Date.now()) } } };
    const r = await fetch(url, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    check('合法書籤寫入 200', r.status === 200, 'HTTP ' + r.status);
  }

  // 2. 非法欄位（多一個 evil 欄位）→ 應 403
  {
    const url = `${FB}/users/${DEV}/bookmarks/rule_evil_field?key=${KEY}`;
    const body = { fields: { key: { stringValue: 'aimee|evil|1' }, id: { stringValue: 'evil' }, p: { integerValue: '1' }, text: { stringValue: 'x' }, ts: { integerValue: '1' }, evil: { stringValue: 'boom' } } };
    const r = await fetch(url, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const t = await r.text();
    check('非法欄位 403', r.status === 403, 'HTTP ' + r.status + ' ' + t.slice(0, 90));
  }

  // 3. 進度文件 deviceId 與路徑不符 → 應 403
  {
    const url = `${FB}/users/${DEV}/progress/main?key=${KEY}`;
    const body = { fields: { deviceId: { stringValue: 'ffffffffffffffffffffffffffffffff' }, aimee: { mapValue: { fields: {} } }, vincent: { mapValue: { fields: {} } }, updatedAt: { integerValue: String(Date.now()) } } };
    const r = await fetch(url, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const t = await r.text();
    check('進度 deviceId 不符 403', r.status === 403, 'HTTP ' + r.status + ' ' + t.slice(0, 90));
  }

  // 4. 進度文件缺欄位 → 應 403
  {
    const url = `${FB}/users/${DEV}/progress/main?key=${KEY}`;
    const body = { fields: { deviceId: { stringValue: DEV }, aimee: { mapValue: { fields: {} } }, updatedAt: { integerValue: String(Date.now()) } } };
    const r = await fetch(url, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    check('進度缺欄位 403', r.status === 403, 'HTTP ' + r.status);
  }

  // 5. 寫入他人 deviceId 路徑 → 應 403
  {
    const other = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
    const url = `${FB}/users/${other}/bookmarks/hijack?key=${KEY}`;
    const body = { fields: { key: { stringValue: 'aimee|hijack|1' }, id: { stringValue: 'hijack' }, p: { integerValue: '1' }, text: { stringValue: 'x' }, ts: { integerValue: '1' } } };
    const r = await fetch(url, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    check('越界寫入他人路徑 403', r.status === 403, 'HTTP ' + r.status);
  }

  // 6. 讀他人路徑 → 應 200 但 0 文件
  {
    const other = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
    const r = await fetch(`${FB}/users/${other}/bookmarks?key=${KEY}`);
    const j = await r.json();
    const n = (j.documents || []).length;
    check('讀他人路徑 0 文件', r.status === 200 && n === 0, 'HTTP ' + r.status + ' docs=' + n);
  }

  // 7. 完全無關路徑 → 應 403
  {
    const r = await fetch(`${FB}/public/leak?key=${KEY}`);
    check('無關路徑 403', r.status === 403, 'HTTP ' + r.status);
  }

  // 清理測試文件
  await fetch(`${FB}/users/${DEV}/bookmarks/rule_ok_test?key=${KEY}`, { method: 'DELETE' });

  const passed = results.filter(Boolean).length;
  console.log(`\n===== 規則邊界: ${passed}/${results.length} 通過 =====`);
  process.exit(passed === results.length ? 0 : 2);
})().catch(e => { console.log('ERR', e.message); process.exit(1); });
