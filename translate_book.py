#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
教材正文四语翻译管线：
  zho = OpenCC 繁转简（自动）
  eng/vie = MyMemory 分段翻译初稿 + 专名占位符保护 + 术后校正
用法:
  python translate_book.py <chapter-json-filename>   # 翻译单章
  python translate_book.py all                        # 翻译所有未完成章节
"""
import json, re, sys, time, urllib.request, urllib.parse, os

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
try:
    import opencc
    CC = opencc.OpenCC('t2s')
except Exception:
    CC = None

BASE = os.path.join('F:', os.sep, '2026-12-05-15-07-05', 'deploy', 'site', 'book')

# 专名保护表：翻译时替换为占位符，翻译后还原（避免机翻乱改术语）
TERMS = [
    'Karuna Ki Do', 'Karuna Ki', 'Karuna Reiki', 'Usui Reiki', 'Sai Baba Reiki',
    'Tera Mai Reiki', 'Seichim', 'Raku Kai', 'Mahavajra', 'Usui Mikao', '臼井瓮男',
    'Hawayo Takata', 'Kathleen Milner', 'Marcy Miller', 'William Lee Rand',
    'Aimee Phlegar', 'Vincent Amador', 'Elizabeth Amazon', 'Isabelle Dussault',
    'Glenn Derrick', 'ICRT', 'Dai Ko Mio', 'Dai Ko Myo', 'Fire Serpent', 'Fire Dragon',
    'Zonar', 'Halu', 'Harth', 'Rama', 'Gnosa', 'Shanti', 'Iava', 'Kriya', 'Om',
    'Dumo', 'CHO-KOO-RAY', 'Sei He Ki', 'Cho Ku Rei', 'Sha Mudra', 'Prana', 'Ki',
    'Maitri', 'Karuna', 'Reiki', 'Tibetan', 'Hong Kong', 'Berne', 'Usui',
]

def protect(text, lang):
    """把专名替换为占位符，返回 (保护后文本, 映射表)"""
    mapping = {}
    out = text
    # 长的先替换，避免短词先命中
    terms = sorted(TERMS, key=len, reverse=True)
    for i, t in enumerate(terms):
        if t in out:
            ph = 'ZZTERM%dZZ' % i
            out = out.replace(t, ph)
            mapping[ph] = t
    return out, mapping

def restore(text, mapping):
    for ph, t in mapping.items():
        text = text.replace(ph, t)
    # 机翻常见乱码修正
    fix = {
        'Komyo Reiki': 'Karuna Ki', 'Compassionate Reiki': 'Karuna Ki',
        'Compassion Reiki': 'Karuna Ki', 'Karuna Ki ki': 'Karuna Ki',
        'Bậc thầy Karuna': 'Karuna Ki',
    }
    for a, b in fix.items():
        text = text.replace(a, b)
    return text

def mm_translate(q, sl, tl):
    url = 'https://api.mymemory.translated.net/get?' + urllib.parse.urlencode(
        {'q': q, 'langpair': sl + '|' + tl})
    for attempt in range(3):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
            d = json.load(urllib.request.urlopen(req, timeout=30))
            if d.get('responseStatus') == 200:
                return d['responseData']['translatedText']
        except Exception:
            pass
        time.sleep(1.2)
    return None

def split_blocks(text, maxlen=480):
    """按空行/句号切成适合 API 的块，保留结构"""
    parts = re.split(r'(\n\n+)', text)
    blocks = []
    for p in parts:
        if not p.strip():
            blocks.append(p)
            continue
        if len(p) <= maxlen:
            blocks.append(p)
            continue
        # 长段落按句号切
        sents = re.split(r'(?<=[。！？\n])', p)
        buf = ''
        for s in sents:
            if len(buf) + len(s) > maxlen and buf:
                blocks.append(buf); buf = ''
            buf += s
        if buf:
            blocks.append(buf)
    return blocks

def translate_text(text, sl, tl):
    protected, mapping = protect(text, tl)
    blocks = split_blocks(protected)
    out = []
    for b in blocks:
        if not b.strip():
            out.append(b); continue
        r = mm_translate(b, sl, tl)
        if r is None:
            print('  [WARN] 翻译失败，保留原文块:', b[:40])
            out.append(b)
        else:
            out.append(r)
        time.sleep(0.25)
    result = ''.join(out)
    return restore(result, mapping)

def main():
    args = sys.argv[1:]
    if not args:
        print('用法: python translate_book.py <chapter.json|all>'); return
    if args[0] == 'all':
        files = [f for f in sorted(os.listdir(os.path.join(BASE, 'data')))
                 if f.endswith('.json') and f != 'glossary.json']
    else:
        files = [args[0]]

    for fn in files:
        dataf = os.path.join(BASE, 'data', fn)
        i18f = os.path.join(BASE, 'i18n', fn)
        if not os.path.exists(dataf):
            print('SKIP (no data):', fn); continue
        src = json.load(open(dataf, encoding='utf-8'))
        yue = src.get('text', '')
        if not yue:
            print('SKIP (empty):', fn); continue
        i18 = json.load(open(i18f, encoding='utf-8')) if os.path.exists(i18f) else {}
        # 已有的章节不重复翻译（除非强制）
        existing = i18.get('text', {})
        zho = existing.get('zho') or (CC.convert(yue) if CC else yue)
        eng = existing.get('eng') or ''
        vie = existing.get('vie') or ''

        print('=== ', fn, ' (', len(yue), '字 ) ===', flush=True)
        if not eng:
            print('  翻译 eng...', flush=True)
            eng = translate_text(yue, 'zh-CN', 'en')
        if not vie:
            print('  翻译 vie...', flush=True)
            vie = translate_text(yue, 'zh-CN', 'vi')

        i18['text'] = {'yue': yue, 'zho': zho, 'eng': eng, 'vie': vie}
        json.dump(i18, open(i18f, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
        print('  完成 ->', {k: len(v) for k, v in i18['text'].items()}, flush=True)

if __name__ == '__main__':
    main()
