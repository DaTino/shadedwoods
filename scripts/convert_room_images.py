"""Convert room art masters (art/rooms/*.png) into web-sized WebP files the frontend serves.

Usage (from repo root):
    uv run --no-project --with pillow python scripts/convert_room_images.py

Writes frontend/public/rooms/{room_id}.webp for every art/rooms/{room_id}.png.
"""
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "art" / "rooms"
DEST = ROOT / "frontend" / "public" / "rooms"
QUALITY = 82
MAX_WIDTH = 1536


def main() -> None:
    DEST.mkdir(parents=True, exist_ok=True)
    sources = sorted(SRC.glob("*.png"))
    if not sources:
        raise SystemExit(f"No PNGs found in {SRC}")
    for src in sources:
        out = DEST / f"{src.stem}.webp"
        with Image.open(src) as im:
            im = im.convert("RGB")
            if im.width > MAX_WIDTH:
                im = im.resize((MAX_WIDTH, round(im.height * MAX_WIDTH / im.width)), Image.LANCZOS)
            im.save(out, "WEBP", quality=QUALITY, method=6)
        print(f"{src.name}: {src.stat().st_size // 1024} KB -> {out.name}: {out.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
