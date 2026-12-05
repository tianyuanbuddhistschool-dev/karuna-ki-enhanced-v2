import os
import re

SITE = "F:/2026-12-05-15-07-05/deploy/site"
AIMEE_AUDIO = "https://karuna-ki-aimee-audio-v2.pages.dev"
VINCENT_AUDIO = "https://karuna-ki-vincent-audio-v2.pages.dev"
BGM_AUDIO = "https://karuna-ki-bgm-audio.pages.dev"

# ---------- 1. 两个手册页：音频指向新 Cloudflare 专案 ----------
for rel, manual in [("aimee/index.html", "aimee"), ("vincent/index.html", "vincent")]:
    fp = os.path.join(SITE, rel)
    with open(fp, "r", encoding="utf-8") as f:
        s = f.read()

    # 移除旧的所有 KK_AUDIO 设定行
    lines = [ln for ln in s.split("\n")
             if "KK_AUDIO_MAP" not in ln and "KK_AUDIO_ORIGIN" not in ln
             and "KK_AUDIO_PAGE_MAP" not in ln and "KK_AUDIO_SHARECODE" not in ln]
    s = "\n".join(lines)

    audio_map = ('{ aimee: "%s", vincent: "%s" }' % (AIMEE_AUDIO, VINCENT_AUDIO))
    page_map = ('{ aimee: "%s", vincent: "%s" }' % (AIMEE_AUDIO, VINCENT_AUDIO))
    block = (
        '<script>window.KK_AUDIO_MAP = ' + audio_map + ';</script>\n'
        '<script>window.KK_AUDIO_PAGE_MAP = ' + page_map + ';</script>\n'
    )
    marker = '<script src="player_v8.js"></script>'
    if marker not in s:
        print("WARN no player marker:", rel)
    else:
        s = s.replace(marker, block + marker, 1)
    with open(fp, "w", encoding="utf-8") as f:
        f.write(s)
    print("AUDIO MAP updated:", rel, "->", audio_map)

# ---------- 2. bgm.js：指向独立 bgm 专案 ----------
fp = os.path.join(SITE, "bgm.js")
with open(fp, "r", encoding="utf-8") as f:
    s = f.read()
s = s.replace("a.src = '/assets/bgm_source_3.mp3';",
              "a.src = '%s/assets/bgm_source_3.mp3';" % BGM_AUDIO)
with open(fp, "w", encoding="utf-8") as f:
    f.write(s)
print("BGM updated ->", BGM_AUDIO)

# ---------- 3. sw.js：bgm 快取路径改外部 URL（唔再走本地） ----------
fp = os.path.join(SITE, "sw.js")
with open(fp, "r", encoding="utf-8") as f:
    s = f.read()
old = "return url.pathname.indexOf('/assets/bgm_source_3.mp3') >= 0 ||"
new = "return url.href.indexOf('%s/assets/bgm_source_3.mp3') >= 0 ||" % BGM_AUDIO
if old in s:
    s = s.replace(old, new, 1)
    with open(fp, "w", encoding="utf-8") as f:
        f.write(s)
    print("sw.js bgm path updated")
else:
    print("sw.js: bgm pattern not found (检查)")

# ---------- 4. 播放器：整页语音已用 KK_AUDIO_PAGE_MAP，需确认 player 支持 ----------
for rel in ["aimee/player_v8.js", "vincent/player_v8.js"]:
    fp = os.path.join(SITE, rel)
    with open(fp, "r", encoding="utf-8") as f:
        s = f.read()
    has_page_map = "KK_AUDIO_PAGE_MAP" in s
    print("player page-map support:", rel, has_page_map)
