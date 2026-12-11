"""Remove solid backgrounds via edge flood-fill and trim transparent padding."""

from __future__ import annotations

from collections import deque
from pathlib import Path

from PIL import Image

PUBLIC = Path(__file__).resolve().parents[1] / "public"

FILES = [
    "otter-warriors-banner-light.png",
    "otter-warriors-banner-dark.png",
    "otter-warriors-banner.png",
    "otter-warrior-head.png",
]

TOLERANCE = 36


def color_close(a: tuple[int, int, int], b: tuple[int, int, int], tol: int) -> bool:
    return max(abs(a[i] - b[i]) for i in range(3)) <= tol


def flood_background(im: Image.Image, tol: int = TOLERANCE) -> Image.Image:
    im = im.convert("RGBA")
    w, h = im.size
    px = im.load()
    bg = [[False] * h for _ in range(w)]

    border: list[tuple[int, int]] = []
    for x in range(w):
        border.append((x, 0))
        border.append((x, h - 1))
    for y in range(h):
        border.append((0, y))
        border.append((w - 1, y))

    for sx, sy in border:
        if bg[sx][sy]:
            continue
        seed = px[sx, sy][:3]
        q: deque[tuple[int, int]] = deque([(sx, sy)])
        bg[sx][sy] = True
        while q:
            x, y = q.popleft()
            r, g, b, _ = px[x, y]
            px[x, y] = (r, g, b, 0)
            for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                if 0 <= nx < w and 0 <= ny < h and not bg[nx][ny]:
                    if color_close(px[nx, ny][:3], seed, tol):
                        bg[nx][ny] = True
                        q.append((nx, ny))

    return im


def trim(im: Image.Image, pad: int = 2) -> Image.Image:
    bbox = im.getbbox()
    if not bbox:
        return im
    left, top, right, bottom = bbox
    left = max(0, left - pad)
    top = max(0, top - pad)
    right = min(im.width, right + pad)
    bottom = min(im.height, bottom + pad)
    return im.crop((left, top, right, bottom))


def process(path: Path) -> tuple[int, int]:
    im = Image.open(path)
    im = flood_background(im)
    im = trim(im)
    im.save(path, optimize=True)
    return im.size


def main() -> None:
    sizes: dict[str, tuple[int, int]] = {}
    for name in FILES:
        path = PUBLIC / name
        if not path.exists():
            continue
        sizes[name] = process(path)
        print(f"{name}: {sizes[name][0]}x{sizes[name][1]}")

    banners = [
        sizes.get("otter-warriors-banner-light.png"),
        sizes.get("otter-warriors-banner-dark.png"),
    ]
    banners = [s for s in banners if s]
    if banners:
        w, h = max(banners, key=lambda s: s[0] / s[1])
        display_w = 230
        display_h = max(1, round(display_w * h / w))
        print(f"Suggested BANNER_WIDTH={display_w} BANNER_HEIGHT={display_h}")


if __name__ == "__main__":
    main()
