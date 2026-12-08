#!/usr/bin/env python3
"""
Reproducible Brand Asset Pipeline for MeetStack.
Reads docs/assets/branding/source/meetstack-logo.png and generates all
required PNGs, favicons, apple-touch-icon, and social/hero banners.
"""
from pathlib import Path
import shutil
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "docs" / "assets" / "branding" / "source" / "meetstack-logo.png"
GENERATED = ROOT / "docs" / "assets" / "branding" / "generated"
SOCIAL = ROOT / "docs" / "assets" / "branding" / "social"
WEB_PUBLIC = ROOT / "apps" / "web" / "public"
WEB_BRANDING = WEB_PUBLIC / "branding"

SIZES = [512, 256, 128, 64, 48, 32, 16]


def ensure_dirs():
    for d in (GENERATED, SOCIAL, WEB_BRANDING):
        d.mkdir(parents=True, exist_ok=True)


def generate_logos(master: Image.Image):
    for size in SIZES:
        resized = master.resize((size, size), Image.Resampling.LANCZOS)
        out = GENERATED / f"logo-{size}.png"
        resized.save(out, format="PNG", optimize=True)

    # Apple Touch Icon (180x180)
    apple = master.resize((180, 180), Image.Resampling.LANCZOS)
    apple.save(GENERATED / "apple-touch-icon.png", format="PNG", optimize=True)

    # Multi-resolution favicon.ico
    master.save(
        GENERATED / "favicon.ico",
        format="ICO",
        sizes=[(16, 16), (32, 32), (48, 48)],
    )

    # Sync to apps/web/public
    shutil.copy2(GENERATED / "favicon.ico", WEB_PUBLIC / "favicon.ico")
    shutil.copy2(GENERATED / "logo-16.png", WEB_BRANDING / "favicon-16x16.png")
    shutil.copy2(GENERATED / "logo-32.png", WEB_BRANDING / "favicon-32x32.png")
    shutil.copy2(GENERATED / "apple-touch-icon.png", WEB_BRANDING / "apple-touch-icon.png")
    shutil.copy2(GENERATED / "logo-64.png", WEB_BRANDING / "logo-64.png")
    shutil.copy2(GENERATED / "logo-128.png", WEB_BRANDING / "logo-128.png")
    shutil.copy2(GENERATED / "logo-512.png", WEB_BRANDING / "logo-512.png")


def load_font(size: int, bold: bool = False):
    candidates = [
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf" if bold else "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf" if bold else "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
    ]
    for path in candidates:
        if Path(path).exists():
            return ImageFont.truetype(path, size)
    return ImageFont.load_default()


def generate_banner(master: Image.Image, width: int, height: int, out_path: Path, show_pills: bool = True):
    bg = Image.new("RGBA", (width, height), (17, 21, 19, 255))
    draw = ImageDraw.Draw(bg)

    # Subtle grid lines
    grid_color = (255, 255, 255, 10)
    for x in range(0, width, 64):
        draw.line([(x, 0), (x, height)], fill=grid_color, width=1)
    for y in range(0, height, 64):
        draw.line([(0, y), (width, y)], fill=grid_color, width=1)

    logo_size = int(height * 0.42)
    logo = master.resize((logo_size, logo_size), Image.Resampling.LANCZOS)
    logo_x = int(width * 0.10)
    logo_y = (height - logo_size) // 2
    bg.paste(logo, (logo_x, logo_y), logo)

    text_x = logo_x + logo_size + 48
    title_font = load_font(int(height * 0.13), bold=True)
    sub_font = load_font(int(height * 0.055), bold=False)
    tag_font = load_font(int(height * 0.036), bold=False)

    title_y = int(height * 0.28)
    draw.text((text_x, title_y), "MeetStack", font=title_font, fill=(248, 250, 252, 255))
    draw.text(
        (text_x, title_y + int(height * 0.17)),
        "The Open Source Event Operating System",
        font=sub_font,
        fill=(148, 163, 184, 255),
    )

    if show_pills:
        draw.text(
            (text_x, title_y + int(height * 0.28)),
            "Local-First  ·  Self-Hosted  ·  Built for Communities",
            font=tag_font,
            fill=(16, 185, 129, 255),
        )

    bg.convert("RGB").save(out_path, format="PNG", optimize=True)


def main():
    ensure_dirs()
    master = Image.open(SOURCE).convert("RGBA")
    generate_logos(master)
    generate_banner(master, 1280, 640, SOCIAL / "social-preview.png", show_pills=True)
    generate_banner(master, 1280, 320, SOCIAL / "hero-banner.png", show_pills=True)
    print("Generated brand assets successfully.")


if __name__ == "__main__":
    main()
