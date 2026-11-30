#!/usr/bin/env python3
"""Водяной знак (логотип + Vreise.ru) на пример резюме «Стандарт».
Использование: python3 tools/watermark-example.py <tile.png> <pages_dir>
  tile.png — плитка водяного знака (логотип + «Vreise.ru») на прозрачном фоне;
  pages_dir — страницы исходного PDF (p-1.jpg, p-2.jpg …, pdftoppm -r 150 -jpeg tools/resume-example-src.pdf <pages_dir>/p).
Результат: public/resume-example-1.jpg, -2.jpg (защищённые страницы для просмотра), public/resume-example.jpg (превью) и public/resume-example.pdf (растровый, с водяным знаком).
Исходный PDF без знака лежит в tools/resume-example-src.pdf и на сайт не отдаётся."""
import sys, glob, os
from PIL import Image, ImageDraw, ImageFont
tile = Image.open(sys.argv[1]).convert("RGBA"); src = sorted(glob.glob(os.path.join(sys.argv[2], "p-*.jpg")))
OUT = os.path.join(os.path.dirname(__file__), "..", "public")
tile.putalpha(tile.getchannel("A").point(lambda a: int(a * 0.42)))           # полупрозрачный знак: читаемо, но резюме видно
tile = tile.resize((int(tile.width * 0.62), int(tile.height * 0.62)), Image.LANCZOS)
pages = []
K = 150 / 72   # pt -> px
def clean(im, n, total):
    """Решение владельца 30.11: в примере резюме нет телефона/мессенджеров — закрашиваем контакты в шапке
    и переписываем подвал «Prepared by Vreise.ru · page N of M» (координаты — pdftotext -bbox исходного PDF)."""
    d = ImageDraw.Draw(im); box = lambda x0, y0, x1, y1: d.rectangle([x0 * K, y0 * K, x1 * K, y1 * K], fill="white")
    box(455, 26, 580, 40)       # «WhatsApp · Telegram +7 …» в шапке
    box(205, 812, 392, 830)     # подвал
    ft = ImageFont.truetype("/usr/share/fonts/truetype/crosextra/Carlito-Regular.ttf", int(7.2 * K * 1.33))
    txt = f"Prepared by Vreise.ru  ·  page {n} of {total}"; w = d.textlength(txt, font=ft)
    d.text((im.width / 2 - w / 2, 816 * K), txt, font=ft, fill=(110, 118, 124))
    return im
for i, f in enumerate(src, 1):
    im = clean(Image.open(f).convert("RGB"), i, len(src)); W, H = im.size; D = int((W * W + H * H) ** .5)
    layer = Image.new("RGBA", (D, D), (0, 0, 0, 0)); gx, gy = tile.width + 90, tile.height + 150
    for r, y in enumerate(range(0, D, gy)):
        for x in range(-gx, D, gx): layer.alpha_composite(tile, (x + (gx // 2 if r % 2 else 0), y)) if 0 <= x + (gx // 2 if r % 2 else 0) < D - 2 else None
    layer = layer.rotate(28, resample=Image.BICUBIC, expand=False).crop(((D - W) // 2, (D - H) // 2, (D - W) // 2 + W, (D - H) // 2 + H))
    big = tile.resize((int(W * .62), int(tile.height * W * .62 / tile.width)), Image.LANCZOS)   # крупный знак по центру страницы
    big.putalpha(big.getchannel("A").point(lambda a: int(a * 0.75)))
    big = big.rotate(28, expand=True, resample=Image.BICUBIC)
    base = im.convert("RGBA"); base.alpha_composite(layer); base.alpha_composite(big, ((W - big.width) // 2, (H - big.height) // 2))
    res = base.convert("RGB"); res.save(os.path.join(OUT, f"resume-example-{i}.jpg"), quality=80, optimize=True); pages.append(res)
t = pages[0].copy(); t.thumbnail((800, 1130)); t.save(os.path.join(OUT, "resume-example.jpg"), quality=78, optimize=True)
pages[0].save(os.path.join(OUT, "resume-example.pdf"), save_all=True, append_images=pages[1:], resolution=150)
print("ok", len(pages))
