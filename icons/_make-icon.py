# ==========================================================================
# _make-icon.py — Ikon utama "SYLA" bergaya splash pembuka.
# Jalankan:  python icons/_make-icon.py
# Menghasilkan: icons/icon-source.png  (1024 x 1024)
# Setelah itu jalankan icons/_build-ios.py untuk semua ukuran + splash.
#
# Desain: latar krem hangat (Hybrid PADECO) dengan glow blush pink di kiri
# atas dan periwinkle di kanan bawah, teks "SYLA" bergradasi pink -> mauve ->
# periwinkle -> navy, tagline "Smart Your Life Assistant", dan garis progres
# tipis. Sama seperti animasi splash di halaman pembuka.
# Isi ikon berada di zona aman tengah supaya tetap rapi saat di-mask
# (maskable icon Android / squircle iOS).
# ==========================================================================

import math
import os
import tempfile

from PIL import Image, ImageDraw, ImageFilter, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
OUT = os.path.join(HERE, "icon-source.png")
FONT_SRC = os.path.join(ROOT, "fonts", "nunito-latin.woff2")

BASE = 1024
SS = 2                    # supersampling
W = BASE * SS


def sc(v):
    return int(round(v * SS))


def lerp(a, b, t):
    return tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3))


def stops_color(t, stops):
    """Warna pada posisi t (0..1) dari daftar (posisi, (r,g,b))."""
    for i in range(len(stops) - 1):
        t0, c0 = stops[i]
        t1, c1 = stops[i + 1]
        if t <= t1 or i == len(stops) - 2:
            u = 0 if t1 == t0 else max(0.0, min(1.0, (t - t0) / (t1 - t0)))
            return lerp(c0, c1, u)
    return stops[-1][1]


def gradient_x(w, h, stops):
    """Gradien horizontal kiri -> kanan."""
    img = Image.new("RGB", (w, h))
    px = img.load()
    for x in range(w):
        c = stops_color(x / max(1, w - 1), stops)
        for y in range(h):
            px[x, y] = c
    return img


def load_font(size, weight):
    """Ambil Nunito langsung dari font aplikasi (woff2) lalu instantiate
    pada weight yang diminta. Bila fontTools tidak tersedia, pakai font
    sistem sebagai cadangan."""
    try:
        from fontTools.ttLib import TTFont
        from fontTools.varLib.instancer import instantiateVariableFont
        if os.path.exists(FONT_SRC):
            f = TTFont(FONT_SRC)
            if "fvar" in f:
                f = instantiateVariableFont(f, {"wght": weight})
            f.flavor = None
            tmp = tempfile.NamedTemporaryFile(suffix=".ttf", delete=False)
            tmp.close()
            f.save(tmp.name)
            try:
                return ImageFont.truetype(tmp.name, size)
            finally:
                try:
                    os.remove(tmp.name)
                except OSError:
                    pass
    except Exception:
        pass
    for cand in (
        r"C:\Windows\Fonts\segoeuib.ttf",
        r"C:\Windows\Fonts\arialbd.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    ):
        if os.path.exists(cand):
            return ImageFont.truetype(cand, size)
    return ImageFont.load_default()


def soft_blob(img, color, box, alpha, blur):
    """Tambahkan cahaya lembut satu warna. Mask abu-abu yang di-blur dipakai
    sebagai alpha supaya area transparan tidak ikut menghitamkan latar."""
    mask = Image.new("L", (BASE, BASE), 0)
    ImageDraw.Draw(mask).ellipse(box, fill=alpha)
    mask = mask.filter(ImageFilter.GaussianBlur(blur))
    layer = Image.new("RGBA", (BASE, BASE), color + (0,))
    layer.putalpha(mask)
    return Image.alpha_composite(img, layer)


def make_background():
    """Latar krem hangat + glow putih lembut + blob pink & periwinkle."""
    grad = Image.new("RGBA", (BASE, BASE), (0, 0, 0, 0))
    px = grad.load()
    top, bot = (250, 247, 242), (242, 239, 233)
    for y in range(BASE):
        c = lerp(top, bot, y / (BASE - 1)) + (255,)
        for x in range(BASE):
            px[x, y] = c
    img = grad

    img = soft_blob(img, (255, 255, 255),
                    [512 - 560, 470 - 430, 512 + 560, 470 + 430], 200, 150)
    img = soft_blob(img, (236, 123, 152),
                    [300 - 300, 255 - 280, 300 + 300, 255 + 280], 58, 115)
    img = soft_blob(img, (130, 150, 214),
                    [735 - 340, 760 - 310, 735 + 340, 760 + 310], 62, 120)

    return img.resize((W, W), Image.LANCZOS)


def tracked_mask(text, font, tracking, baseline_y):
    """Mask teks dengan jarak antarhuruf (letter-spacing). Mengembalikan
    mask dan rentang x supaya gradien bisa dipetakan ke seluruh teks."""
    widths = [font.getlength(ch) for ch in text]
    total = sum(widths) + tracking * (len(text) - 1)
    x = (W - total) / 2.0
    mask = Image.new("L", (W, W), 0)
    d = ImageDraw.Draw(mask)
    cx = x
    for ch, cw in zip(text, widths):
        d.text((cx, baseline_y), ch, font=font, fill=255, anchor="ls")
        cx += cw + tracking
    return mask, int(x), int(x + total)


def fill_mask(mask, x0, x1, stops):
    grad = gradient_x(max(1, x1 - x0), W, stops)
    full = Image.new("RGB", (W, W), stops[-1][1])
    full.paste(grad, (x0, 0))
    layer = Image.new("RGBA", (W, W), (0, 0, 0, 0))
    layer.paste(full, (0, 0))
    layer.putalpha(mask)
    return layer


def draw_icon():
    img = make_background()

    # ---------- SYLA ----------
    f_logo = load_font(sc(238), 800)
    mask_logo, x0, x1 = tracked_mask("SYLA", f_logo, tracking=sc(26), baseline_y=sc(514))
    logo_stops = [
        (0.00, (212, 130, 165)),
        (0.27, (176, 140, 196)),
        (0.58, (130, 150, 214)),
        (1.00, (27, 42, 94)),
    ]
    img = Image.alpha_composite(img, fill_mask(mask_logo, x0, x1, logo_stops))

    # ---------- Smart Your Life Assistant ----------
    f_tag = load_font(sc(52), 700)
    mask_tag, x0, x1 = tracked_mask(
        "Smart Your Life Assistant", f_tag, tracking=sc(2.4), baseline_y=sc(614))
    tag_stops = [
        (0.00, (226, 140, 174)),
        (0.30, (192, 143, 195)),
        (0.60, (143, 157, 220)),
        (1.00, (34, 55, 111)),
    ]
    img = Image.alpha_composite(img, fill_mask(mask_tag, x0, x1, tag_stops))

    # ---------- garis progres pink -> periwinkle ----------
    line_w, line_h = sc(300), sc(10)
    lx = (W - line_w) // 2
    ly = sc(668)
    line_stops = [(0.0, (236, 159, 187)), (0.5, (181, 150, 210)), (1.0, (130, 150, 214))]
    lgrad = gradient_x(line_w, line_h, line_stops).convert("RGBA")
    lmask = Image.new("L", (line_w, line_h), 0)
    ImageDraw.Draw(lmask).rounded_rectangle(
        [0, 0, line_w - 1, line_h - 1], radius=line_h // 2, fill=255)
    lgrad.putalpha(lmask)
    img.alpha_composite(lgrad, (lx, ly))

    return img.convert("RGB").resize((BASE, BASE), Image.LANCZOS)


def main():
    img = draw_icon()
    img.save(OUT, "PNG", optimize=True)
    print("sumber ->", os.path.relpath(OUT, ROOT), img.size)


if __name__ == "__main__":
    main()
