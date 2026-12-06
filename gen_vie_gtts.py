#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
越南语教材语音：edge-tts 的 vi-VN-NamMinhNeural 对长文本会间歇性 NoAudioReceived，
改用 gTTS 稳定生成（越南语女声）。输出到 audio-book/assets/tts/vie/{id}.mp3。
用法：python gen_vie_gtts.py [all|章节关键字]
"""
import os, sys, json, glob, time, asyncio
from gtts import gTTS

BASE = os.path.join('F:', os.sep, '2026-12-05-15-07-05', 'deploy')
BOOK = os.path.join(BASE, 'site', 'book')
OUT = os.path.join(BASE, 'audio-book', 'assets', 'tts', 'vie')
CONC = 1
REQ_GAP = 15                 # 每章之间等待秒数，避免 Google TTS 429 限流


def clean(text):
    lines = []
    for ln in text.split('\n'):
        s = ln.strip()
        if not s:
            continue
        if s.replace('-', '').replace('|', '').replace(' ', '') == '':
            continue
        lines.append(s.replace('**', '').replace('__', ''))
    return '\n'.join(lines)


def synth(cid, text):
    out = os.path.join(OUT, cid + '.mp3')
    if os.path.exists(out) and os.path.getsize(out) > 1000:
        return 'SKIP', out
    err = ''
    for attempt in range(6):
        try:
            g = gTTS(text, lang='vi')
            g.save(out)
            if os.path.exists(out) and os.path.getsize(out) > 1000:
                return 'OK', out
        except Exception as e:
            err = str(e)[:120]
        try:
            os.remove(out)
        except OSError:
            pass
        # 429 限流需较长退避
        time.sleep(8 * (attempt + 1))
    return 'FAIL:' + err, out


def main():
    os.makedirs(OUT, exist_ok=True)
    only = None
    for a in sys.argv[1:]:
        if a != 'all':
            only = a
    files = sorted(glob.glob(os.path.join(BOOK, 'i18n', '*.json')))
    if only:
        files = [f for f in files if only in f]
    jobs = []
    for f in files:
        cid = os.path.basename(f)[:-5]
        txt = json.load(open(f, encoding='utf-8')).get('text', {}).get('vie', '')
        if txt.strip():
            jobs.append((cid, clean(txt)))
    print('JOBS', len(jobs), flush=True)

    sem = asyncio.Semaphore(CONC)
    n = {'i': 0}

    async def one(cid, txt):
        async with sem:
            await asyncio.sleep(REQ_GAP)
            st, out = await asyncio.to_thread(synth, cid, txt)
        n['i'] += 1
        print('[%d/%d] %s %s %dKB' % (
            n['i'], len(jobs), cid, st,
            os.path.getsize(out) // 1024 if os.path.exists(out) else 0), flush=True)

    async def run():
        await asyncio.gather(*[one(c, t) for c, t in jobs])
    asyncio.run(run())
    print('DONE', flush=True)


if __name__ == '__main__':
    main()
