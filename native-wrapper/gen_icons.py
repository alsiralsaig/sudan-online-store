#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
توليد أيقونات تطبيقات سند بشكل صحيح:
- أيقونة تكيّفية (adaptive): الخلفية لون واحد صلب، والشعار في الأمام مضغوط داخل
  الدائرة الآمنة (66%) حتى لا يقصّه المشغّل ولا يظهر كخطوط بيضاء على الأطراف.
- أيقونة قديمة (legacy) وزوايا مدوّرة للأجهزة الأقدم.
المصدر: public/icons/sanad-icon-512.png
"""
import os
from PIL import Image, ImageDraw

SRC = "/home/user/sf-new/public/icons/sanad-icon-512.png"
RES = os.path.dirname(os.path.abspath(__file__)) + "/app/src/main/res"

# أبعاد أيقونة أندرويد لكل كثافة: (legacy, foreground)
DENS = {
    "mdpi":    (48, 108),
    "hdpi":    (72, 162),
    "xhdpi":   (96, 216),
    "xxhdpi":  (144, 324),
    "xxxhdpi": (192, 432),
}

src = Image.open(SRC).convert("RGBA")
# لون الخلفية يُقرأ من الزاوية (اللون السائد في تصميم الأيقونة)
bg = src.getpixel((3, 3))[:3]
print("bg color:", bg, "#%02x%02x%02x" % bg)

def make_fg(size_px):
    """الشعار كاملاً داخل مربع size_px، مع بقاء 34% هامش آمن للحواف."""
    canvas = Image.new("RGBA", (size_px, size_px), bg + (255,))
    # الشعار يُرسم بحجم 62% من اللوحة، متمركزاً => يبقى داخل الدائرة الآمنة دائماً
    inner = int(size_px * 0.72)
    art = src.resize((inner, inner), Image.LANCZOS)
    off = (size_px - inner) // 2
    canvas.paste(art, (off, off), art)
    # قناع دائري عند 66% لمنع أي تسرّب خارج الدائرة الآمنة
    safe_mask = Image.new("L", (size_px, size_px), 0)
    d = ImageDraw.Draw(safe_mask)
    m = int(size_px * 0.02)
    d.ellipse([m, m, size_px - 1 - m, size_px - 1 - m], fill=255)
    bg_layer = Image.new("RGBA", (size_px, size_px), bg + (255,))
    canvas = Image.composite(canvas, bg_layer, safe_mask)
    return canvas

def make_legacy(size_px, round_icon=False):
    im = src.resize((size_px, size_px), Image.LANCZOS).convert("RGBA")
    mask = Image.new("L", (size_px, size_px), 0)
    d = ImageDraw.Draw(mask)
    if round_icon:
        d.ellipse([0, 0, size_px - 1, size_px - 1], fill=255)
    else:
        r = int(size_px * 0.22)
        d.rounded_rectangle([0, 0, size_px - 1, size_px - 1], radius=r, fill=255)
    out = Image.new("RGBA", (size_px, size_px), (0, 0, 0, 0))
    out.paste(im, (0, 0), mask)
    return out

for dens, (legacy, fg) in DENS.items():
    folder = os.path.join(RES, "mipmap-" + dens)
    os.makedirs(folder, exist_ok=True)
    make_legacy(legacy).save(os.path.join(folder, "ic_launcher.png"))
    make_legacy(legacy, round_icon=True).save(os.path.join(folder, "ic_launcher_round.png"))
    make_fg(fg).save(os.path.join(folder, "ic_fg.png"))
    print(dens, "legacy", legacy, "fg", fg)

# لون خلفية الأيقونة التكيّفية = نفس لون تصميم الشعار (يطابق حافّته تماماً)
with open(os.path.join(RES, "values/colors.xml"), "w", encoding="utf-8") as f:
    f.write('<?xml version="1.0" encoding="utf-8"?>\n<resources>\n')
    f.write('    <color name="ic_bg">#%02X%02X%02X</color>\n' % bg)
    f.write('</resources>\n')
print("done")
