# -*- coding: utf-8 -*-
"""生成隨身練習四語語音 → deploy/audio-practice/practice/{lang}/{id}.mp3
   每檔驗證真 MP3 magic byte（ID3 / MPEG frame sync），失敗自動重試。
"""
import asyncio, io, json, os, sys
import edge_tts

SITE = r"F:/2026-12-05-15-07-05/deploy/site"
OUT = r"F:/2026-12-05-15-07-05/deploy/audio-practice/practice"
VOICE = {"yue": "zh-HK-WanLungNeural", "zho": "zh-CN-YunxiNeural",
         "eng": "en-US-BrianNeural", "vie": "vi-VN-NamMinhNeural"}
RATE = {"yue": "-10%", "zho": "-10%", "eng": "-6%", "vie": "-6%"}

MAGIC = (b"ID3", b"\xff\xfb", b"\xff\xf3", b"\xff\xf2", b"\xff\xfa", b"\xff\xf9")


def is_mp3(p):
    try:
        with open(p, "rb") as f:
            h = f.read(4)
        return len(h) >= 3 and (h[:3] == b"ID3" or h[:2] in MAGIC[1:])
    except Exception:
        return False


async def one(text, lang, out):
    os.makedirs(os.path.dirname(out), exist_ok=True)
    if is_mp3(out) and os.path.getsize(out) > 3000:
        return "cached"
    for attempt in range(5):
        try:
            c = edge_tts.Communicate(text, VOICE[lang], rate=RATE[lang])
            await c.save(out)
            if is_mp3(out) and os.path.getsize(out) > 3000:
                return "ok"
            print("   bad file, retry %d: %s" % (attempt + 1, out))
        except Exception as e:
            print("   ERR %s: %s" % (out, str(e)[:120]))
        await asyncio.sleep(1.2 + attempt * 0.8)
    return "FAIL"


async def main():
    d = json.load(io.open(os.path.join(SITE, "practice.json"), encoding="utf-8"))
    jobs = []
    for s in d["scenes"]:
        for g in s["segments"]:
            for lang in ("yue", "zho", "eng", "vie"):
                txt = g["text"][lang].strip()
                out = os.path.join(OUT, lang, g["id"] + ".mp3")
                jobs.append((txt, lang, out, g["id"]))

    print("total jobs =", len(jobs))
    sem = asyncio.Semaphore(4)   # 併發 4，避免被限流
    results = {"ok": 0, "cached": 0, "FAIL": 0}
    fails = []

    async def wrapped(txt, lang, out, sid):
        async with sem:
            r = await one(txt, lang, out)
            results[r] = results.get(r, 0) + 1
            if r == "FAIL":
                fails.append((sid, lang))
            print("%-6s %-4s %-10s %s" % (sid, lang, r, os.path.basename(out)))

    await asyncio.gather(*[wrapped(*j) for j in jobs])
    print("SUMMARY", results)
    if fails:
        print("FAILS", fails)
        sys.exit(1)


asyncio.run(main())
