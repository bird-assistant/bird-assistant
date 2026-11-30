"""Render the pinned OFL brush caption and the original 24px share glyph at 3x."""
import argparse
import asyncio
import hashlib
import json
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont
from playwright.async_api import async_playwright

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--brush-font', required=True, type=Path)
parser.add_argument('--browser', required=True)
args = parser.parse_args()
root = Path(__file__).resolve().parents[1]
font_source = next(item for item in json.loads((root / 'docs/design/visual-0.4.29/fonts/font-study.json').read_text())['sources'] if item['id'] == 'mashan')
assert hashlib.sha256(args.brush_font.read_bytes()).hexdigest() == font_source['sha256']
font = ImageFont.truetype(str(args.brush_font), 84)
caption = '让这一页，乘风去见鸟友'
box = font.getbbox(caption)
image = Image.new('RGBA', (box[2] - box[0] + 20, box[3] - box[1] + 16))
ImageDraw.Draw(image).text((10 - box[0], 8 - box[1]), caption, font=font, fill='#285b49')
image.quantize(colors=128).save(root / 'miniprogram/assets/sharing-whisper.png', optimize=True)
art = root / 'docs/design/visual-0.4.40/artwork'
art.mkdir(parents=True, exist_ok=True)
svg = '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"><g fill="none" stroke="#285b49" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M7 10H5v10h14V10h-2M12 13V4M8.5 7.5 12 4l3.5 3.5"/></g></svg>'
(art / 'share.svg').write_text(svg)
async def raster_share():
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(executable_path=args.browser, args=['--no-sandbox'])
        page = await browser.new_page(viewport={'width': 24, 'height': 24}, device_scale_factor=4)
        await page.set_content('<style>html,body{margin:0;background:transparent}</style>' + svg)
        await page.screenshot(path=str(root / 'miniprogram/assets/icons/share.png'), omit_background=True)
        await browser.close()
asyncio.run(raster_share())
(art / 'caption.json').write_text(json.dumps({'text': caption, 'font': font_source, 'license': '../../visual-0.4.29/fonts/mashan-OFL.txt', 'image': 'miniprogram/assets/sharing-whisper.png'}, ensure_ascii=False, indent=2) + '\n')
print('Caption and share glyph rendered; no runtime font download.')
