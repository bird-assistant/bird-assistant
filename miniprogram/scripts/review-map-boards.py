"""Compose review screenshots without changing the product renderings."""
import argparse
import asyncio
from pathlib import Path
from playwright.async_api import async_playwright

async def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('directory')
    parser.add_argument('--browser', required=True)
    args = parser.parse_args()
    root = Path(args.directory).resolve()
    boards = {
        'phone-board.png': (1183, '0.4.26 · 地图与照片详情', [
            ('首页地图', 'map-home.png', 365),
            ('观察详情', 'observation.png', 365),
            ('鸟种资料', 'species.png', 365),
        ]),
        'foldable-board.png': (1640, '0.4.26 · 完整地图与共享详情区', [
            ('Pura X Max 尺寸窗口 · 完整地图', 'pura-x-max-map.png', 780),
            ('三折宽窗口 · 三分之一详情', 'trifold-detail.png', 780),
        ]),
    }
    async with async_playwright() as p:
        browser = await p.chromium.launch(executable_path=args.browser, args=['--no-sandbox', '--allow-file-access-from-files'])
        page = await browser.new_page(reduced_motion='reduce')
        for filename, (width, title, panels) in boards.items():
            figures = ''.join(f'<figure style="width:{size}px"><figcaption>{label}</figcaption><img src="{(root/image).as_uri()}"></figure>' for label, image, size in panels)
            html = f'''<!doctype html><meta charset="utf-8"><style>
            *{{box-sizing:border-box}}body{{margin:0;padding:28px;background:white;color:#153d2f;font:15px -apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif}}h1{{font-size:26px;margin:0 0 22px;font-weight:600}}main{{display:flex;gap:16px;align-items:start}}figure{{margin:0;flex:none}}figcaption{{font-size:14px;color:#4c6b5c;margin:0 0 12px}}img{{display:block;width:100%;height:auto;border:1px solid #e3ebe6;border-radius:18px}}p{{margin:18px 0 0;font-size:12px;color:#6c8175}}
            </style><h1>{title}</h1><main>{figures}</main><p>当前源码布局预览；底图及原生系统栏为示意。详情页可继续向下滚动。</p>'''
            source = root / (filename.removesuffix('.png') + '.html')
            source.write_text(html)
            await page.set_viewport_size({'width': width, 'height': 1000})
            await page.goto(source.as_uri())
            await page.evaluate('document.fonts.ready')
            await page.screenshot(path=str(root/filename), full_page=True, scale='css')
            source.unlink()
        await browser.close()

asyncio.run(main())
