"""Check the rendered pixels after top_slots.py and motion_frames.py.

Layout bounds alone cannot catch a translucent ancestor, a solid underlay
behind a gradient or a missing brand image.
"""
from pathlib import Path
import json

from PIL import Image

build = Path(__file__).resolve().parents[1] / '.build'


def brand_pixels(path, rect):
    x, y, w, h = (round(rect[k]) for k in ('x', 'y', 'width', 'height'))
    # The outer two pixels may blend with the artwork below the logo.
    with Image.open(path) as img:
        return [img.getpixel((x + col, y + row))[:3]
                for row in range(h) for col in range(w)
                if (col + .5 - w / 2)**2 + (row + .5 - h / 2)**2 < (w / 2 - 2)**2]


def headers():
    root = build / 'top-slots'
    positions = json.loads((root / 'positions.json').read_text())
    count = 0
    for window, slots in positions.items():
        assert {'home', 'journal', 'focus', 'latest', 'user', 'mine', 'local'} <= slots.keys()
        reference = brand_pixels(root / f'{window}-home.png', slots['home'])
        assert len(set(reference)) > 50, (window, 'missing logo')
        for state, box in slots.items():
            pixels = brand_pixels(root / f'{window}-{state}.png', box)
            assert pixels == reference, (window, state, 'logo changed on switching tabs')
            count += 1
    print(count, 'brand checks in', len(positions), 'size and theme combinations')


def soft_edges(line):
    # Sample from both ends, including the inset, toward the centre of
    # the first row. The tint ramps up faster on the left than the right.
    def red(fraction):
        return line[round((len(line) - 1) * fraction)][0]

    for side in (0, 1):
        edge, a, b, core = (red(abs(side - t)) for t in (.04, .09, .15, .23))
        if edge < 252 or not (edge >= a + 2 and a >= b + 2 and b >= core + 2):
            return False
    r, g, b = line[len(line) // 2]
    return g > b > r and 12 <= 255 - r <= 48


def highlight():
    root = build / 'motion-frames'
    scenes = json.loads((root / 'index.json').read_text())
    last = next(n - 1 for key, _, n, _ in scenes if key == 'row')
    with Image.open(root / 'row-0.png') as before, Image.open(root / f'row-{last}.png') as after:
        assert before.size == after.size
        w, h = before.size
        # Locate the horizontal strips clear of thumbnails and labels in
        # the unselected light-theme list. Check the top AND bottom of the
        # highlighted row, so a short stripe cannot accidentally pass.
        matches = []
        for y in range(h // 2, 3 * h // 4):
            if any(min(before.getpixel((x, y))[:3]) < 254 for x in range(0, w, 3)):
                continue
            line = [after.getpixel((x, y))[:3] for x in range(w)]
            if soft_edges(line):
                matches.append(y)
        assert len(matches) >= 6 and matches[-1] - matches[0] >= .065 * h, matches
        assert matches[-1] - matches[0] < .12 * h, 'tint extends into the next row'
        print(len(matches), 'clear scanlines fade to paper on both sides', (matches[0], matches[-1]))


if __name__ == '__main__':
    headers()
    highlight()
