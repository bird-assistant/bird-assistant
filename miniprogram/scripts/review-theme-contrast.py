"""Inspect local WXML/WXSS projections. This is not native/device acceptance.

Input: light-*/dark-* folders containing the projection generator's manifests.
Authored pages, photo/gradient backdrops, disabled text and map annotations are excluded;
the flat, enabled dark interface text target is 4.5. Monochrome UI glyph target: 3.
"""
import argparse
import asyncio
import json
from pathlib import Path
from urllib.parse import unquote, urlparse

from PIL import Image
from playwright.async_api import async_playwright

MEASURE = r"""() => {
 const rgba=s=>{const a=s.match(/[\d.]+/g)?.map(Number);return a?.length>=3?[...a.slice(0,3),a[3]??1]:[0,0,0,0]};
 const over=(a,b)=>{const alpha=a[3]+b[3]*(1-a[3]);return alpha?[...a.slice(0,3).map((v,i)=>(v*a[3]+b[i]*b[3]*(1-a[3]))/alpha),alpha]:[0,0,0,0]};
 const lum=c=>c.slice(0,3).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4}).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);
 const ratio=(a,b)=>(Math.max(lum(a),lum(b))+.05)/(Math.min(lum(a),lum(b))+.05);
 const bg=e=>{let value=[0,0,0,0],gradient=false;for(let n=e;n&&value[3]<.999;n=n.parentElement){const s=getComputedStyle(n);if(s.backgroundImage!=='none')gradient=true;value=over(value,rgba(s.backgroundColor));}return {value:over(value,[255,255,255,1]),gradient};};
 const state=e=>{let opacity=1,disabled=false;for(let n=e;n;n=n.parentElement){opacity*=Number(getComputedStyle(n).opacity);if(n.matches('button[disabled]'))disabled=true;}return{opacity,disabled};};
 const texts=[],glyphs=[];
 for(const e of document.querySelectorAll('body *')){
  if(!e.getClientRects().length||getComputedStyle(e).visibility==='hidden')continue;
  const style=getComputedStyle(e),status=state(e);let background=bg(e);
  if(status.opacity<.03)continue;
  const tab=e.closest('.forum-tab');
  if(tab){const indicator=tab.parentElement.querySelector('.forum-tab-indicator'),a=tab.getBoundingClientRect(),b=indicator?.getBoundingClientRect();if(b&&a.x+a.width/2>=b.x&&a.x+a.width/2<=b.right)background=bg(indicator);}
  if(e.matches('img.ui-glyph'))glyphs.push({selector:e.className,control:e.closest('button')?.className,src:e.src,filter:style.filter,background:background.value.slice(0,3),gradient:background.gradient,...status});
  if(!e.textContent.trim()||!Array.from(e.childNodes).some(n=>n.nodeType===3&&n.textContent.trim())||e.closest('.projection-journal-page,.element-text,.share-page,.projection-map-label,.projection-credit'))continue;
  const color=rgba(style.color);color[3]*=status.opacity;
  texts.push({text:e.textContent.trim().slice(0,70),selector:e.tagName.toLowerCase()+'.'+Array.from(e.classList).join('.'),color:style.color,background:background.value.slice(0,3).map(Math.round),gradient:background.gradient,...status,ratio:Number(ratio(over(color,background.value),background.value).toFixed(2))});
 }
 return {texts,glyphs,overflow:document.documentElement.scrollWidth>innerWidth+1};
}"""


def luminance(rgb):
    channels = [v / 255 for v in rgb]
    return sum((v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4) * w
               for v, w in zip(channels, (.2126, .7152, .0722)))


def glyph_ratio(row, cache):
    if row['filter'] == 'none':
        path = unquote(urlparse(row['src']).path)
        if path not in cache:
            image = Image.open(path).convert('RGBA')
            data = image.get_flattened_data() if hasattr(image, 'get_flattened_data') else image.getdata()
            pixels = [p for p in data if p[3] >= 200]
            cache[path] = [sum(p[i] for p in pixels) / len(pixels) for i in range(3)] if pixels else None
        color = cache[path]
    elif row['filter'].startswith('brightness(0)'):
        color = [255, 255, 255] if 'invert(1)' in row['filter'] else [0, 0, 0]
    else:
        return None
    if color is None:
        return None
    background = row['background']
    color = [c * row['opacity'] + b * (1 - row['opacity']) for c, b in zip(color, background)]
    a, b = luminance(color), luminance(background)
    return round((max(a, b) + .05) / (min(a, b) + .05), 2)


async def main(args):
    directory = Path(args.directory).resolve()
    jobs = []
    for manifest in sorted(directory.glob('*/*-review-manifest.json')):
        theme = manifest.parent.name.split('-', 1)[0]
        if theme not in ('dark', 'light'):
            continue
        jobs.extend((manifest.parent, theme, row) for row in json.loads(manifest.read_text()))
    if not jobs:
        raise SystemExit('No light/dark projection manifests found')
    queue = asyncio.Queue()
    for job in jobs:
        queue.put_nowait(job)
    results, cache = [], {}
    async with async_playwright() as playwright:
        browser = await playwright.chromium.launch(executable_path=args.browser,
                                                   args=['--no-sandbox', '--allow-file-access-from-files'])

        async def worker():
            page = await browser.new_page(reduced_motion='reduce')
            while not queue.empty():
                folder, theme, row = queue.get_nowait()
                await page.set_viewport_size({'width': row['width'], 'height': row['height']})
                await page.emulate_media(color_scheme='light' if theme == 'dark' else 'dark')
                await page.goto((folder / row['filename']).as_uri())
                await page.evaluate('document.fonts.ready')
                measured = await page.evaluate(MEASURE)
                failures = []
                if measured['overflow']:
                    failures.append({'kind': 'horizontal overflow'})
                flat = [r for r in measured['texts'] if not r['disabled'] and not r['gradient']]
                if theme == 'dark':
                    failures.extend({'kind': 'text contrast', **r} for r in flat if r['ratio'] < 4.5)
                    for glyph in measured['glyphs']:
                        if glyph['disabled'] or glyph['gradient']:
                            continue
                        ratio = glyph_ratio(glyph, cache)
                        if ratio is not None and ratio < 3:
                            failures.append({'kind': 'glyph contrast', 'selector': glyph['selector'],
                                             'control': glyph['control'], 'asset': Path(urlparse(glyph['src']).path).name, 'ratio': ratio})
                    # The stretched sibling indicator must remain readable under every label.
                    if await page.locator('.forum-tab-indicator').count():
                        await page.evaluate("""() => {const e=document.querySelector('.forum-tab-indicator');e.style.cssText+=';transition:none;left:4px;width:calc(100% - 8px)';}""")
                        motion = await page.evaluate(MEASURE)
                        failures.extend({'kind': 'elastic label contrast', **r} for r in motion['texts']
                                        if '.forum-tab' in r['selector'] and r['ratio'] < 4.5)
                results.append({'theme': theme, 'state': row['state'], 'profile': row['id'],
                                'textPairs': len(flat), 'minFlatText': min((r['ratio'] for r in flat), default=None),
                                'glyphs': len(measured['glyphs']), 'failures': failures})
            await page.close()

        await asyncio.gather(*(worker() for _ in range(3)))
        await browser.close()
    report = {'cases': len(results), 'failedCases': sum(bool(r['failures']) for r in results),
              'scope': 'local source projections; opposite OS preference; authored pages, disabled text, gradient/photo backdrops and mock-map annotations excluded from flat text gate',
              'textTarget': 4.5, 'glyphTarget': 3, 'results': sorted(results, key=lambda r: (r['theme'], r['state'], r['profile']))}
    Path(args.output).write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n')
    print(json.dumps({'cases': report['cases'], 'failedCases': report['failedCases'],
                      'first': [r for r in report['results'] if r['failures']][:5]}, ensure_ascii=False))
    if report['failedCases']:
        raise SystemExit(1)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('directory')
    parser.add_argument('--browser', required=True)
    parser.add_argument('--output', required=True)
    asyncio.run(main(parser.parse_args()))
