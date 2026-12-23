# ==========================================================================
# _build-ios.py — Membuat ikon & splash screen iOS dari satu sumber.
# Jalankan: python icons/_build-ios.py
# Yang dihasilkan:
#   icons/icon-180.png            apple-touch-icon (Home Screen)
#   icons/apple-splash/*.png      splash untuk ukuran iPhone/iPad umum
# Sumber warna diambil dari palet aplikasi (indigo / steel netral), bukan tebakan.
# ==========================================================================

import os
import math
from PIL import Image, ImageDraw, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
OUT_SPLASH = os.path.join(HERE, "apple-splash")

# Gambar sumber ikon (persegi, resolusi tinggi). Bila ada, semua ukuran
# diturunkan dari file ini supaya identitas ikon konsisten di semua platform.
SOURCE = os.path.join(HERE, "icon-source.png")

# Palet dari css/style.css (krem hangat tema Hybrid, senada splash pembuka)
BG_TOP = (247, 244, 239)
BG_BOT = (240, 237, 231)
BRAND = (74, 111, 165)
BRAND_SOFT = (251, 252, 254)
INK = (35, 48, 66)

# Ukuran splash: (lebar logis, tinggi logis, skala) -> px
SPLASHES = [
    ("iphone-se", 375, 667, 2),
    ("iphone-8plus", 414, 736, 3),
    ("iphone-x", 375, 812, 3),
    ("iphone-11", 414, 896, 2),
    ("iphone-12", 390, 844, 3),
    ("iphone-13pro", 390, 844, 3),
    ("iphone-14pro", 393, 852, 3),
    ("iphone-14promax", 430, 932, 3),
    ("iphone-15", 393, 852, 3),
    ("iphone-15promax", 430, 932, 3),
    ("ipad-9", 810, 1080, 2),
    ("ipad-pro-11", 834, 1194, 2),
    ("ipad-pro-12", 1024, 1366, 2),
]


def gradient(size):
    """Gradien vertikal lembut dari abu terang ke abu kebiruan."""
    w, h = size
    img = Image.new("RGB", (w, h), BG_TOP)
    d = ImageDraw.Draw(img)
    for y in range(h):
        t = y / max(1, h - 1)
        c = tuple(round(BG_TOP[i] + (BG_BOT[i] - BG_TOP[i]) * t) for i in range(3))
        d.line([(0, y), (w, y)], fill=c)
    return img


def heart_points(cx, cy, s, n=180):
    """Kurva hati parametrik yang rapi (tanpa lekuk di tengah atas)."""
    pts = []
    for i in range(n):
        t = 2 * math.pi * i / n
        x = 16 * math.sin(t) ** 3
        y = -(13 * math.cos(t) - 5 * math.cos(2 * t)
              - 2 * math.cos(3 * t) - math.cos(4 * t))
        pts.append((cx + x * s / 16.0, cy + y * s / 16.0))
    return pts


def draw_mark(img, cx, cy, r, ring=True):
    """Tanda aplikasi: monogram sederhana di dalam lingkaran putih."""
    d = ImageDraw.Draw(img, "RGBA")
    r = float(r)
    cx = float(cx)
    cy = float(cy)
    # Lingkaran putih sebagai piring
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=BRAND_SOFT + (255,))
    if ring:
        d.ellipse([cx - r, cy - r, cx + r, cy + r],
                  outline=(255, 255, 255, 210), width=max(2, int(r // 22)))

    # Hati dengan kurva parametrik: ujung atas selalu menyatu mulus.
    s = r * 0.60
    d.ellipse([cx - s * 0.42, cy - s * 0.42, cx + s * 0.42, cy + s * 0.42], fill=BRAND + (255,))
    return img


def build_icon(size):
    """Ikon penuh. Bila ada icon-source.png, semua ukuran diturunkan dari
    gambar itu (LANCZOS) supaya identitas ikon konsisten. Tanpa sumber,
    pakai tanda hati lama sebagai cadangan."""
    if os.path.exists(SOURCE):
        img = Image.open(SOURCE).convert("RGB")
        w, h = img.size
        s = min(w, h)
        img = img.crop(((w - s) // 2, (h - s) // 2, (w + s) // 2, (h + s) // 2))
        return img.resize((size, size), Image.LANCZOS)

    img = Image.new("RGB", (size, size), BRAND)
    # Gradien diagonal halus supaya tidak terlihat datar
    d = ImageDraw.Draw(img)
    for i in range(size):
        t = i / max(1, size - 1)
        c = tuple(round(BRAND[j] + (BG_BOT[j] - BRAND[j]) * t * 0.55) for j in range(3))
        d.line([(0, i), (size, i)], fill=c)

    img = img.convert("RGBA")
    draw_mark(img, size / 2, size / 2, size * 0.30, ring=False)
    return img.convert("RGB")


def build_splash(w, h):
    img = gradient((w, h)).convert("RGBA")

    if os.path.exists(SOURCE):
        side = int(min(w, h) * 0.30)
        icon = build_icon(side).convert("RGBA")
        mask = Image.new("L", (side, side), 0)
        ImageDraw.Draw(mask).rounded_rectangle(
            [0, 0, side - 1, side - 1], radius=int(side * 0.23), fill=255)
        x = (w - side) // 2
        y = int(h * 0.46) - side // 2

        shadow = Image.new("RGBA", (side, side), (0, 0, 0, 0))
        shadow.paste((40, 60, 95, 90), (0, 0), mask)
        shadow = shadow.filter(ImageFilter.GaussianBlur(max(2, side * 0.045)))
        img.alpha_composite(shadow, (x + int(side * 0.02), y + int(side * 0.05)))
        img.paste(icon, (x, y), mask)
        return img.convert("RGB")

    # Cadangan: tanda sederhana.
    r = min(w, h) * 0.115
    draw_mark(img, w / 2, h * 0.46, r)
    return img.convert("RGB")


def main():
    os.makedirs(OUT_SPLASH, exist_ok=True)

    # Simpan ikon lama sekali saja, supaya bisa dikembalikan bila perlu.
    backup = os.path.join(HERE, "_old")
    for name in ("icon-180.png", "icon-192.png", "icon-512.png"):
        src = os.path.join(HERE, name)
        if os.path.exists(src):
            os.makedirs(backup, exist_ok=True)
            dst = os.path.join(backup, name)
            if not os.path.exists(dst):
                with open(src, "rb") as f:
                    data = f.read()
                with open(dst, "wb") as f:
                    f.write(data)

    # Satu identitas untuk semua platform: iOS (180), Android (192/512).
    for size, name in ((180, "icon-180.png"), (192, "icon-192.png"), (512, "icon-512.png")):
        img = build_icon(size)
        path = os.path.join(HERE, name)
        img.save(path, "PNG", optimize=True)
        print("ikon  ->", os.path.relpath(path, ROOT), img.size)

    for name, w, h, scale in SPLASHES:
        px_w, px_h = w * scale, h * scale
        img = build_splash(px_w, px_h)
        out = os.path.join(OUT_SPLASH, "%s-%dx%d.png" % (name, px_w, px_h))
        img.save(out, "PNG", optimize=True)
        print("splash->", os.path.relpath(out, ROOT), img.size)


if __name__ == "__main__":
    main()
