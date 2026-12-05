// 補下載 Vincent 白話整頁音（p_vincent_pXXX.mp3，4 語言 × 40 頁）
const https = require('https');
const fs = require('fs');
const path = require('path');

const SRC = 'https://karuna-ki-vincent-audio.pages.dev/vincent/assets/tts_pages';
const DST = path.join(__dirname, 'audio-vincent', 'vincent', 'assets', 'tts_pages');
const LANGS = ['yue', 'zho', 'eng', 'vie'];
const MAXPAGE = 40;

function get(url, dest) {
  return new Promise((resolve, reject) => {
    const file = fs.createWriteStream(dest);
    https.get(url, { timeout: 60000 }, res => {
      if (res.statusCode !== 200) {
        file.close(); fs.unlinkSync(dest);
        res.resume();
        return reject(new Error('HTTP ' + res.statusCode + ' ' + url));
      }
      res.pipe(file);
      file.on('finish', () => file.close(() => resolve(fs.statSync(dest).size)));
    }).on('error', err => {
      try { fs.closeSync(file); fs.unlinkSync(dest); } catch (e) {}
      reject(err);
    });
  });
}

(async () => {
  let ok = 0, skip = 0;
  const fail = [];
  for (const lang of LANGS) {
    const dir = path.join(DST, lang);
    fs.mkdirSync(dir, { recursive: true });
    for (let p = 1; p <= MAXPAGE; p++) {
      const name = `p_vincent_p${String(p).padStart(3, '0')}.mp3`;
      const dest = path.join(dir, name);
      if (fs.existsSync(dest) && fs.statSync(dest).size > 1000) { skip++; continue; }
      try {
        const size = await get(`${SRC}/${lang}/${name}`, dest);
        ok++;
        console.log(`  ✓ ${lang}/${name}  ${(size / 1024).toFixed(0)}KB`);
      } catch (e) {
        fail.push(`${lang}/${name}: ${e.message}`);
        console.log(`  ✗ ${lang}/${name}  ${e.message}`);
      }
    }
  }
  console.log(`\n下載完成: 新增 ${ok}, 已有 ${skip}, 失敗 ${fail.length}`);
  if (fail.length) console.log('失敗清單:\n' + fail.join('\n'));
})();
