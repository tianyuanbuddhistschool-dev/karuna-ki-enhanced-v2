#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
越南语教材语音生成：edge-tts Python API + 块级持久缓存 + ffmpeg 拼接。
关键设计：每个块成功就写入持久缓存目录 vie_parts/{cid}/pNNN.mp3，
下一轮只补缺失块 —— 每轮单调收敛，绝不倒退。
只有全部块齐了才拼接成最终 MP3。
"""
import json, os, glob, asyncio, tempfile, shutil, time
import edge_tts

BASE = os.path.join('F:', os.sep, '2026-12-05-15-07-05', 'deploy')
BOOK = os.path.join(BASE, 'site', 'book', 'i18n')
OUT = os.path.join(BASE, 'audio-book', 'assets', 'tts', 'vie')
PARTS = os.path.join(BASE, 'audio-book', 'vie_parts')  # 持久块缓存
FFMPEG = r'C:\Users\cheun\Projects\nighttalk\ffmpeg\ffmpeg.exe'
VOICE = 'vi-VN-NamMinhNeural'
MAX_CHARS = 600
CHUNK_SEM = 4
RETRY = 6
GAP = 0.5

import gen_book_audio as G


async def synth_chapter(cid, text, outfile, gsem):
    chunks = G.split_chunks(G.clean_for_tts(text), MAX_CHARS)
    cdir = os.path.join(PARTS, cid)
    os.makedirs(cdir, exist_ok=True)
    total = len(chunks)

    async def one(i, ch):
        part = os.path.join(cdir, 'p%03d.mp3' % i)
        if os.path.exists(part) and os.path.getsize(part) > 500:
            return i, True, 'cached'
        last = ''
        for attempt in range(RETRY):
            async with gsem:
                try:
                    c = edge_tts.Communicate(ch, VOICE)
                    await c.save(part)
                    await asyncio.sleep(GAP)
                    if os.path.exists(part) and os.path.getsize(part) > 500:
                        return i, True, 'new'
                except Exception as e:
                    last = type(e).__name__
            await asyncio.sleep(1.0 * (attempt + 1))
        # 清理失败残留
        if os.path.exists(part) and os.path.getsize(part) <= 500:
            os.remove(part)
        return i, False, last

    results = await asyncio.gather(*[one(i, ch) for i, ch in enumerate(chunks)])
    bad = [(i, s) for i, ok, s in results if not ok]
    cached = sum(1 for i, ok, s in results if s == 'cached')
    new = sum(1 for i, ok, s in results if s == 'new')
    if bad:
        return 1, '%d/%d chunks ready (cached=%d new=%d), pending=%s' % (
            total - len(bad), total, cached, new, [i for i, s in bad])

    # 全部块齐 → 拼接
    listfile = os.path.join(cdir, 'list.txt')
    with open(listfile, 'w', encoding='utf-8') as f:
        for i in range(total):
            p = os.path.join(cdir, 'p%03d.mp3' % i)
            f.write("file '%s'\n" % p.replace('\\', '/'))
    proc = await asyncio.create_subprocess_exec(
        FFMPEG, '-y', '-f', 'concat', '-safe', '0', '-i', listfile,
        '-c', 'copy', outfile,
        stdout=asyncio.subprocess.DEVNULL, stderr=asyncio.subprocess.PIPE)
    _, err = await proc.communicate()
    return proc.returncode, err.decode('utf-8', 'ignore')[:150]


async def main():
    os.makedirs(OUT, exist_ok=True)
    os.makedirs(PARTS, exist_ok=True)
    jobs = []
    for p in sorted(glob.glob(BOOK + '/*.json')):
        cid = os.path.basename(p)[:-5]
        outfile = os.path.join(OUT, cid + '.mp3')
        if os.path.exists(outfile) and os.path.getsize(outfile) > 1000:
            print('SKIP', cid, flush=True)
            continue
        d = json.load(open(p, encoding='utf-8'))
        txt = d.get('text', {}).get('vie', '')
        if txt:
            jobs.append((cid, txt, outfile))

    print('JOBS', len(jobs), 'CHUNK_SEM', CHUNK_SEM, flush=True)
    gsem = asyncio.Semaphore(CHUNK_SEM)
    n = {'i': 0, 'ok': 0, 'fail': 0}
    for cid, txt, outfile in jobs:
        t0 = time.time()
        rc, err = await synth_chapter(cid, txt, outfile, gsem)
        good = rc == 0 and os.path.exists(outfile) and os.path.getsize(outfile) > 1000
        n['i'] += 1
        n['ok' if good else 'fail'] += 1
        print('[%d/%d] %s %s %ds %dKB %s' % (
            n['i'], len(jobs), cid, 'OK' if good else 'PART',
            round(time.time() - t0),
            os.path.getsize(outfile) // 1024 if os.path.exists(outfile) else 0,
            err), flush=True)
        await asyncio.sleep(0.8)
    print('ROUND DONE ok=%d partial=%d' % (n['ok'], n['fail']), flush=True)


if __name__ == '__main__':
    asyncio.run(main())
