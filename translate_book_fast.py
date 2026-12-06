#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
教材四语翻译管线（并行版）：
  zho = OpenCC 繁转简
  eng/vie = MyMemory 并行分段翻译 + 专名占位保护 + 修复重试
用法:
  python translate_book_fast.py all          # 翻译所有 eng/vie 未完成的章
  python translate_book_fast.py <chapter>    # 单章
"""
import json, re, sys, time, urllib.request, urllib.parse, os
from concurrent.futures import ThreadPoolExecutor, as_completed

BASE = os.path.join('F:', os.sep, '2026-12-05-15-07-05', 'deploy', 'site', 'book')

TERMS = [
    'Karuna Ki Do', 'Karuna Ki', 'Karuna Reiki', 'Usui Reiki', 'Sai Baba Reiki',
    'Tera Mai Reiki', 'Seichim', 'Raku Kai', 'Usui Mikao', 'Hawayo Takata',
    'Kathleen Milner', 'Marcy Miller', 'William Lee Rand', 'Aimee Phlegar',
    'Vincent Amador', 'Elizabeth Amazon', 'Isabelle Dussault', 'Glenn Derrick',
    'ICRT', 'Dai Ko Mio', 'Dai Ko Myo', 'Fire Serpent', 'Fire Dragon',
    'Zonar', 'Halu', 'Harth', 'Rama', 'Gnosa', 'Shanti', 'Iava', 'Kriya', 'Om',
    'Dumo', 'CHO-KOO-RAY', 'Sei He Ki', 'Cho Ku Rei', 'Sha Mudra', 'Prana',
    'Maitri', 'Karuna', 'Reiki', 'Tibetan',
]

def protect(text):
    mapping = {}
    out = text
    for i, t in enumerate(sorted(TERMS, key=len, reverse=True)):
        if t in out:
            ph = 'ZZT%dQ' % i
            out = out.replace(t, ph)
            mapping[ph] = t
    return out, mapping

def restore(text, mapping):
    for ph, t in mapping.items():
        text = text.replace(ph, t)
    fix = {
        'Komyo Reiki': 'Karuna Ki', 'Compassionate Reiki': 'Karuna Ki',
        'Compassion Reiki': 'Karuna Ki', 'Reiki Karuna Ki': 'Karuna Ki',
    }
    for a, b in fix.items():
        text = text.replace(a, b)
    return text

def mm(q, sl, tl):
    url = 'https://api.mymemory.translated.net/get?' + urllib.parse.urlencode(
        {'q': q, 'langpair': sl + '|' + tl})
    for attempt in range(4):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
            d = json.load(urllib.request.urlopen(req, timeout=30))
            if d.get('responseStatus') == 200:
                r = d['responseData']['translatedText']
                # 拒绝返回原文（失败标志）
                if r and r.strip() != q.strip():
                    return r
        except Exception:
            pass
        time.sleep(0.8 + attempt * 0.5)
    return None

def split_blocks(text, maxlen=450):
    """按结构切块，保留换行"""
    parts = re.split(r'(\n\n+)', text)
    blocks = []
    for p in parts:
        if not p.strip() or p.strip() == '---':
            blocks.append(p)
            continue
        if len(p) <= maxlen:
            blocks.append(p); continue
        sents = re.split(r'(?<=[。！？\n])', p)
        buf = ''
        for s in sents:
            if len(buf) + len(s) > maxlen and buf:
                blocks.append(buf); buf = ''
            buf += s
        if buf:
            blocks.append(buf)
    return blocks

def translate(text, sl, tl):
    protected, mapping = protect(text)
    blocks = split_blocks(protected)
    results = [None] * len(blocks)
    with ThreadPoolExecutor(max_workers=8) as ex:
        futs = {}
        for i, b in enumerate(blocks):
            if not b.strip() or b.strip() == '---':
                results[i] = b
            else:
                futs[ex.submit(mm, b, sl, tl)] = i
        for f in as_completed(futs):
            i = futs[f]
            r = f.result()
            results[i] = r if r is not None else blocks[i]
    # 对失败（仍是中文）的块串行重试一次
    for i, r in enumerate(results):
        if r and re.search(r'[\u4e00-\u9fff]', r) and blocks[i].strip() and blocks[i].strip() != '---':
            rr = mm(blocks[i], sl, tl)
            if rr:
                results[i] = rr
    return restore(''.join(results), mapping)

def main():
    args = sys.argv[1:]
    if not args:
        print('用法: python translate_book_fast.py all|<chapter>'); return
    if args[0] == 'all':
        files = [f for f in sorted(os.listdir(os.path.join(BASE, 'data')))
                 if f.endswith('.json') and f != 'glossary.json']
    else:
        files = [f for f in os.listdir(os.path.join(BASE, 'data'))
                 if args[0] in f and f.endswith('.json')]

    for fn in sorted(files):
        dataf = os.path.join(BASE, 'data', fn)
        i18f = os.path.join(BASE, 'i18n', fn)
        if not os.path.exists(dataf): continue
        src = json.load(open(dataf, encoding='utf-8'))
        yue = src.get('text', '')
        if not yue: continue
        i18 = json.load(open(i18f, encoding='utf-8')) if os.path.exists(i18f) else {}
        txt = i18.get('text', {})
        eng = txt.get('eng', '')
        vie = txt.get('vie', '')
        need = ('eng' if not eng else '') + (' vie' if not vie else '')
        if not need.strip():
            print('SKIP done:', fn, flush=True); continue
        print('=== %s (%d字) 需要: %s ===' % (fn, len(yue), need), flush=True)
        if not eng:
            t0 = time.time()
            eng = translate(yue, 'zh-CN', 'en')
            print('  eng 完成 %.1fs' % (time.time() - t0), flush=True)
        if not vie:
            t0 = time.time()
            vie = translate(yue, 'zh-CN', 'vi')
            print('  vie 完成 %.1fs' % (time.time() - t0), flush=True)
        txt['yue'] = yue
        if not txt.get('zho'):
            try:
                import opencc
                txt['zho'] = opencc.OpenCC('t2s').convert(yue)
            except Exception:
                txt['zho'] = yue
        txt['eng'] = eng
        txt['vie'] = vie
        i18['text'] = txt
        json.dump(i18, open(i18f, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
        print('  写入 ->', {k: len(v) for k, v in txt.items()}, flush=True)

if __name__ == '__main__':
    main()
