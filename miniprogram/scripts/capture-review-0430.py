"""Capture source screens and arrange review boards. Native WeChat acceptance is separate."""
import argparse
import asyncio
import json
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
from playwright.async_api import async_playwright

def board(out,name,panels,note):
    font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',16)
    small=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',12)
    images=[Image.open(file).convert('RGB') for _,file in panels]
    width=40+sum(i.width for i in images)+20*(len(images)-1);height=106+max(i.height for i in images)
    canvas=Image.new('RGB',(width,height),'#eef4f0');draw=ImageDraw.Draw(canvas);x=20
    for (title,_),image in zip(panels,images):
        draw.text((x,16),title,font=font,fill='#2a553d');canvas.paste(image,(x,48));x+=image.width+20
    draw.text((20,height-34),note,font=small,fill='#72867a');canvas.save(out/name,optimize=True)

async def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('journal',type=Path);p.add_argument('studio',type=Path);p.add_argument('output',type=Path);p.add_argument('--reference',type=Path);p.add_argument('--browser',default='/tmp/chromium');args=p.parse_args();args.output.mkdir(parents=True,exist_ok=True)
    cases=[('journal','journalDeck','gallery',365,814,''),('journal','journalDeck','cover-window',327,327,''),('journal','journalDeck','unfolded-gallery',940,666,''),('journal','editorPhotoAppearance','photo-appearance',365,814,'.photo-appearance'),('journal','editorPhotoMetadata','photo-metadata',940,666,'.photo-metadata'),('journal','editorPhotoAppearance','unfolded-editor',1108,776,'.photo-appearance'),('studio','threadedPost','reply-chain',365,814,'.thread-expand'),('studio','threadedPostExpanded','reply-chain-expanded',365,814,'.thread-children'),('studio','threadedPostExpanded','reply-composer',365,814,'#reply-composer'),('studio','publish','publication',365,814,'.publish-heading'),('studio','publish','publication-settings',365,814,'.publish-setting-label'),('studio','composePhotos','composer',365,814,''),('studio','birdLibrary','field-guide',365,814,'')]
    async with async_playwright() as pw:
        browser=await pw.chromium.launch(executable_path=args.browser,args=['--no-sandbox','--allow-file-access-from-files']);page=await browser.new_page(reduced_motion='reduce')
        for family,state,name,w,h,scroll in cases:
            directory=args.journal if family=='journal' else args.studio
            rows=json.loads((directory/(family+'-review-manifest.json')).read_text());row=next(r for r in rows if r['state']==state and r['width']==w and r['height']==h)
            await page.set_viewport_size({'width':w,'height':h});await page.goto((directory/row['filename']).resolve().as_uri());await page.evaluate('document.fonts.ready')
            if scroll:await page.locator(scroll).scroll_into_view_if_needed()
            await page.screenshot(path=str(args.output/(name+'.png')))
        await browser.close()
    board(args.output,'editor-board.png',[('Photo appearance',args.output/'photo-appearance.png'),('Photo metadata / unfolded',args.output/'photo-metadata.png')],'Source previews. Manual metadata values are labelled layout fixtures; no camera or author values are inferred.')
    board(args.output,'forum-board.png',[(title,args.output/(file+'.png')) for title,file in [('Composer','composer'),('Publication controls','publication-settings'),('Reply chain / collapsed','reply-chain'),('Reply chain / expanded','reply-chain-expanded')]],'Actual WXML/WXSS source screens with fixture posts. Reply targets, drafts and service feature gates remain.')
    board(args.output,'compatibility-board.png',[('Short cover window',args.output/'cover-window.png'),('Unfolded journal / larger canvas + inspector',args.output/'unfolded-editor.png')],'Available-window projections. Physical hinges, keyboard and native WeChat touch behavior still require device acceptance.')
    if args.reference:
        ref=Image.open(args.reference).convert('RGB');ref.crop((0,0,ref.width,660)).resize((365,419),Image.Resampling.LANCZOS).save(args.output/'reference-crop.png')
        Image.open(args.output/'gallery.png').crop((0,230,365,649)).save(args.output/'implemented-crop.png')
        board(args.output,'deck-reference.png',[('Your E crop',args.output/'reference-crop.png'),('Implemented gallery',args.output/'implemented-crop.png')],'Compare cover spacing and perspective. Existing journal artwork and original document aspect ratios are preserved.')
    (args.output/'screen-provenance.json').write_text(json.dumps({'version':'0.4.30','source':'Compiled controller + current WXML/WXSS, captured in Chromium. Not native WeChat.','metadataFixture':'Author-entered layout examples, not EXIF from the credited fixture photos.','reference':'User-supplied focused E crop; only used for the carousel comparison.','photoCredits':'../journal-0.4.27/fixtures/credits.json','cases':cases},indent=2)+'\n')

asyncio.run(main())
