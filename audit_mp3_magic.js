// 可靠審核：驗 MP3 magic byte（ID3 / MPEG frame sync），唔信 HTTP status（SPA fallback 會返 200 HTML）
const https = require('https');
const BASE = {
  aimee: 'https://karuna-ki-aimee-audio-v2.pages.dev/aimee/assets/tts_pages',
  vincent: 'https://karuna-ki-vincent-audio-v2.pages.dev/vincent/assets/tts_pages'
};
const LANGS = ['yue', 'zho', 'eng', 'vie'];
const MAXPAGE = { aimee: 51, vincent: 40 };

function isMp3(buf) {
  if (!buf || buf.length < 4) return false;
  if (buf[0] === 0x49 && buf[1] === 0x44 && buf[2] === 0x33) return true; // ID3
  if (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0) return true;            // MPEG frame sync
  return false;
}

function fetchHead(url) {
  return new Promise(resolve => {
    const req = https.get(url, { timeout: 30000 }, res => {
      if (res.statusCode !== 200) { res.resume(); return resolve({ status: res.statusCode, mp3: false }); }
      const chunks = [];
      res.on('data', c => {
        chunks.push(c);
        if (Buffer.concat(chunks).length >= 4) { res.destroy(); resolve({ status: 200, mp3: isMp3(Buffer.concat(chunks)) }); }
      });
      res.on('end', () => resolve({ status: 200, mp3: isMp3(Buffer.concat(chunks)) }));
    });
    req.on('error', () => resolve({ status: 0, mp3: false }));
    req.on('timeout', () => { req.destroy(); resolve({ status: 0, mp3: false }); });
  });
}

(async () => {
  for (const manual of Object.keys(BASE)) {
    let okOrig = 0, okPlain = 0, nOrig = 0, nPlain = 0;
    const missO = [], missP = [];
    for (const lang of LANGS) {
      for (let p = 1; p <= MAXPAGE[manual]; p++) {
        const name = `${manual}_p${String(p).padStart(3, '0')}.mp3`;
        nOrig++;
        const o = await fetchHead(`${BASE[manual]}/${lang}/${name}`);
        if (o.mp3) okOrig++; else missO.push(`${lang}/${name}[${o.status}]`);
        nPlain++;
        const pl = await fetchHead(`${BASE[manual]}/${lang}/p_${name}`);
        if (pl.mp3) okPlain++; else missP.push(`${lang}/${name}[${pl.status}]`);
      }
    }
    console.log(`=== ${manual} ===`);
    console.log(`  原文  ${okOrig}/${nOrig}  真 MP3`);
    console.log(`  白話  ${okPlain}/${nPlain}  真 MP3`);
    if (missO.length) console.log('  原文缺:', missO.join(' '));
    if (missP.length) console.log('  白話缺:', missP.join(' '));
  }
})();
