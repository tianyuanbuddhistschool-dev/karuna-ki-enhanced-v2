#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
教材正文四语语音生成：读 book/i18n/{id}.json 的 text 四语，用 edge-tts 生成 MP3。
输出到 audio-book/assets/tts/{lang}/{chapter-id}.mp3
部署 audio-book 目录到 Cloudflare Pages 后，线上路径即 /assets/tts/{lang}/{id}.mp3，
与 book/index.html 的 BOOK_AUDIO + '/assets/tts/' 一致。

用法：
  python gen_book_audio.py all                # 全部，默认 12 并发
  python gen_book_audio.py ch04               # 只生成 ch04
  python gen_book_audio.py all --conc=16      # 自定义并发数

支持中断续跑（已在进度表且文件 > 1KB 就跳过）。
"""
import json, os, sys, asyncio, tempfile, re, time, shutil

BASE = os.path.join('F:', os.sep, '2026-12-05-15-07-05', 'deploy')
BOOK = os.path.join(BASE, 'site', 'book')
OUT = os.path.join(BASE, 'audio-book', 'assets', 'tts')
FFMPEG = r'C:\Users\cheun\Projects\nighttalk\ffmpeg\ffmpeg.exe'
MAX_CHARS = 600           # 越南语对长文本极敏感，600 字符块实测稳定
CHUNK_CONC = 1            # 单章内部块串行（越南语必须串行）
RETRY = 6                 # 失败重试次数（服务端间歇性拒答）

VOICES = {
    'yue': 'zh-HK-WanLungNeural',
    'zho': 'zh-CN-YunxiNeural',
    'eng': 'en-US-BrianNeural',
    'vie': 'vi-VN-NamMinhNeural',
}
LANGS = ['yue', 'zho', 'eng', 'vie']
DEFAULT_CONC = 6


def meta_path():
    return os.path.join(OUT, '_progress.json')


def load_progress():
    p = meta_path()
    if os.path.exists(p):
        try:
            return json.load(open(p, encoding='utf-8'))
        except Exception:
            pass
    return {'done': []}


def save_progress(prog):
    os.makedirs(OUT, exist_ok=True)
    tmp = meta_path() + '.tmp'
    json.dump(prog, open(tmp, 'w', encoding='utf-8'), ensure_ascii=False)
    os.replace(tmp, meta_path())


def clean_for_tts(text):
    """去掉 markdown 表格分隔线/强调符号，转成语音可读文本"""
    lines = []
    for ln in text.split('\n'):
        s = ln.strip()
        if not s:
            lines.append('')
            continue
        if re.match(r'^[-|\s]+$', s) and len(s) > 3:
            lines.append('')
            continue
        s = s.replace('**', '').replace('__', '')
        lines.append(s)
    return '\n'.join(lines)


def split_chunks(text, max_chars=MAX_CHARS):
    """按段落/句子切块，尽量不在句中截断"""
    chunks, cur = [], ''
    for para in text.split('\n'):
        if not para.strip():
            if cur:
                cur += '\n'
            continue
        if len(cur) + len(para) + 1 <= max_chars:
            cur = (cur + '\n' + para) if cur else para
            continue
        if cur:
            chunks.append(cur.rstrip())
            cur = ''
        if len(para) <= max_chars:
            cur = para
            continue
        # 段落本身超长：按句子切
        sents = re.split(r'(?<=[.!?。！？;；])\s+', para)
        buf = ''
        for s in sents:
            if len(buf) + len(s) + 1 <= max_chars:
                buf = (buf + ' ' + s) if buf else s
            else:
                if buf:
                    chunks.append(buf)
                buf = s
        if buf:
            cur = buf
    if cur.strip():
        chunks.append(cur.rstrip())
    return [c for c in chunks if c.strip()]


async def synth_chunk(text, voice, outfile, rate='+0%'):
    # 走临时文件避免命令行长度限制
    fd, txtfile = tempfile.mkstemp(suffix='.txt', prefix='booktts_')
    try:
        with os.fdopen(fd, 'w', encoding='utf-8') as f:
            f.write(text)
        cmd = ['edge-tts', '--voice', voice, '--rate', rate,
               '--file', txtfile, '--write-media', outfile]
        last = ''
        for attempt in range(RETRY):
            proc = await asyncio.create_subprocess_exec(
                *cmd, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.PIPE)
            out, err = await proc.communicate()
            last = err.decode('utf-8', 'ignore')
            if (proc.returncode == 0 and os.path.exists(outfile)
                    and os.path.getsize(outfile) > 500):
                return 0, ''
            try:
                os.remove(outfile)
            except OSError:
                pass
            if attempt < RETRY - 1:
                await asyncio.sleep(1.5 * (attempt + 1))
        return 1, last
    finally:
        try:
            os.remove(txtfile)
        except OSError:
            pass


async def synth(text, voice, outfile, rate='+0%'):
    chunks = split_chunks(text)
    if len(chunks) <= 1:
        return await synth_chunk(text, voice, outfile, rate)
    # 多块：并发生成各块 → ffmpeg 无损拼接
    tmpdir = tempfile.mkdtemp(prefix='booktts_parts_')
    sem = asyncio.Semaphore(CHUNK_CONC)

    async def one(i, ch):
        part = os.path.join(tmpdir, 'part%03d.mp3' % i)
        async with sem:
            rc, err = await synth_chunk(ch, voice, part, rate)
        ok = rc == 0 and os.path.exists(part) and os.path.getsize(part) > 500
        return i, part, ok, err

    try:
        results = await asyncio.gather(*[one(i, ch) for i, ch in enumerate(chunks)])
        for i, part, ok, err in results:
            if not ok:
                return 1, 'chunk %d failed: %s' % (i, err[:300])
        parts = [r[1] for r in sorted(results)]
        listfile = os.path.join(tmpdir, 'list.txt')
        with open(listfile, 'w', encoding='utf-8') as f:
            for part in parts:
                f.write("file '%s'\n" % part.replace('\\', '/'))
        cmd = [FFMPEG, '-y', '-f', 'concat', '-safe', '0',
               '-i', listfile, '-c', 'copy', outfile]
        proc = await asyncio.create_subprocess_exec(
            *cmd, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.PIPE)
        out, err = await proc.communicate()
        return proc.returncode, err.decode('utf-8', 'ignore')
    finally:
        shutil.rmtree(tmpdir, ignore_errors=True)


async def main():
    args = sys.argv[1:]
    only = None
    conc = DEFAULT_CONC
    for a in args:
        if a.startswith('--conc='):
            try:
                conc = max(1, int(a.split('=', 1)[1]))
            except ValueError:
                pass
        elif a != 'all':
            only = a

    files = [f for f in sorted(os.listdir(os.path.join(BOOK, 'i18n')))
             if f.endswith('.json')]
    if only:
        files = [f for f in files if only in f]

    prog = load_progress()
    done = set(prog['done'])
    jobs = []
    for fn in files:
        i18 = json.load(open(os.path.join(BOOK, 'i18n', fn), encoding='utf-8'))
        cid = fn[:-5]
        texts = i18.get('text', {})
        for lang in LANGS:
            key = cid + '|' + lang
            outdir = os.path.join(OUT, lang)
            os.makedirs(outdir, exist_ok=True)
            outfile = os.path.join(outdir, cid + '.mp3')
            if key in done and os.path.exists(outfile) and os.path.getsize(outfile) > 1000:
                continue
            txt = texts.get(lang, '')
            if not txt:
                print('SKIP empty', key, flush=True)
                continue
            jobs.append((key, lang, cid, outfile, clean_for_tts(txt)))

    total = len(jobs)
    print('JOBS', total, 'CONCURRENCY', conc, flush=True)
    sem = asyncio.Semaphore(conc)
    counter = {'n': 0, 'ok': 0, 'fail': 0}
    lock = asyncio.Lock()

    async def worker(key, lang, cid, outfile, txt):
        async with sem:
            t0 = time.time()
            rc, err = await synth(txt, VOICES[lang], outfile)
            good = (rc == 0 and os.path.exists(outfile)
                    and os.path.getsize(outfile) > 1000)
            async with lock:
                counter['n'] += 1
                if good:
                    counter['ok'] += 1
                    done.add(key)
                else:
                    counter['fail'] += 1
                print('[%d/%d] %s %s %ds (%d KB)%s' % (
                    counter['n'], total, key,
                    'OK' if good else 'FAIL',
                    round(time.time() - t0),
                    os.path.getsize(outfile) // 1024 if os.path.exists(outfile) else 0,
                    '' if good else ' err=' + err[:600].replace('\n', ' | ')),
                    flush=True)
                if counter['n'] % 5 == 0 or counter['n'] == total:
                    prog['done'] = sorted(done)
                    save_progress(prog)

    await asyncio.gather(*[worker(*j) for j in jobs])
    prog['done'] = sorted(done)
    save_progress(prog)
    print('ALL DONE ok=%d fail=%d' % (counter['ok'], counter['fail']), flush=True)


if __name__ == '__main__':
    asyncio.run(main())
