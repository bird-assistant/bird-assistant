"""Capture current source projections, with fictional records and credited fixture photos."""
import argparse
import asyncio
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
from playwright.async_api import async_playwright

async def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('output', type=Path)
    parser.add_argument('--browser', required=True)
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    cases = [('journal', 'journalDeck'), ('journal', 'journalArmed'), ('journal', 'journalUp'),
             ('journal', 'editorPhoto'), ('personal', 'growth'), ('personal', 'chatTools'),
             ('personal', 'groupMembers'), ('personal', 'personalCalendar'),
             ('photos', 'postPhoto'), ('photos', 'postPhotoBack'), ('personal', 'personalHome')]
    shots = {}
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(executable_path=args.browser, args=['--no-sandbox', '--allow-file-access-from-files'])
        page = await browser.new_page(viewport={'width': 365, 'height': 814}, reduced_motion='reduce', device_scale_factor=2)
        for category, state in cases:
            path = args.source / f'review-0439-{category}' / f'{state}-huawei-pura-80-pro-365x814.html'
            await page.goto(path.resolve().as_uri())
            await page.evaluate('document.fonts.ready')
            if state == 'personalCalendar':
                await page.evaluate("document.querySelector('.observation-calendar').scrollIntoView();window.scrollBy(0,-92)")
            if state == 'personalHome':
                await page.evaluate('window.scrollTo(0,document.documentElement.scrollHeight)')
            file = args.output / (state + '.png')
            await page.screenshot(path=str(file))
            shots[state] = file
        await browser.close()
    font = ImageFont.truetype('DejaVuSans.ttf', 15)
    for name, selected, columns in [
        ('journal-editor.jpg', ['journalDeck', 'journalArmed', 'journalUp', 'editorPhoto'], 2),
        ('profile-messaging.jpg', ['growth', 'chatTools', 'groupMembers', 'personalCalendar'], 2),
        ('post-flip.jpg', ['postPhoto', 'postPhotoBack'], 2),
    ]:
        board = Image.new('RGB', (365 * columns, 842 * ((len(selected) + columns - 1) // columns)), '#e4e9e5')
        draw = ImageDraw.Draw(board)
        for index, state in enumerate(selected):
            x, y = index % columns * 365, index // columns * 842
            draw.text((x + 8, y + 5), state, font=font, fill='#234e3d')
            image = Image.open(shots[state]); image.thumbnail((365, 814)); board.paste(image, (x, y + 28))
        board.save(args.output / name, quality=90)
    print(args.output)

asyncio.run(main())
