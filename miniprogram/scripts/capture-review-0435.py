"""Capture implemented messaging/activity screens; content is explicitly fictional fixtures."""
import argparse
import asyncio
import json
import tempfile
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
from playwright.async_api import async_playwright

parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('directory');parser.add_argument('output');parser.add_argument('--browser',default='/usr/bin/chromium')
args=parser.parse_args();root=Path(args.directory).resolve();out=Path(args.output).resolve();out.mkdir(parents=True,exist_ok=True)
rows=json.loads((root/'personal-review-manifest.json').read_text());font=ImageFont.truetype('DejaVuSans.ttf',16);small=ImageFont.truetype('DejaVuSans.ttf',13)
boards={
 'messaging-board':[('inbox','01 / Whole group rows'),('chat','02 / Private conversation'),('group','03 / Group conversation'),('chatLongInput','04 / Growing draft, fixed actions')],
 'voice-board':[('chatVoice','01 / Hold to speak'),('chatVoiceSend','02 / Right swipe to send'),('chatVoiceReview','03 / Release inserts into draft'),('chatVoiceError','04 / Connection failure, retry')],
 'crop-and-settings-board':[('groupSettings','01 / Compact group settings'),('groupMembers','02 / Group members'),('groupInvite','03 / Invite friends'),('groupAvatarCrop','04 / Outside-crop mask')],
 'calendar-and-records-board':[('personalCalendar','01 / Glass calendar'),('personalCalendarSigned','02 / Daily check-in'),('personalDetailAudio','03 / Saved audio observation'),('personalSettings','04 / Settings and permissions')],
 'utility-board':[('friends','01 / Friends and local remarks'),('inboxGroupsCollapsed','02 / More room for direct messages'),('forward','03 / Forward a public post'),('locationPickerSelected','04 / Pick a map location')],
 'recovery-board':[('inboxError','01 / Refresh failure, rows retained'),('inboxEmpty','02 / No conversations yet'),('personalCalendarError','03 / Check-in service unavailable'),('groupAvatarError','04 / Avatar save failure')]
}
async def main():
 with tempfile.TemporaryDirectory(prefix='bird-0435-shots-') as temp:
  async with async_playwright() as pw:
   browser=await pw.chromium.launch(executable_path=args.browser,args=['--no-sandbox','--allow-file-access-from-files']);page=await browser.new_page(reduced_motion='reduce')
   async def capture(state,w,h):
    row=next(r for r in rows if r['state']==state and r['width']==w and r['height']==h and not r.get('safeBottom'));await page.set_viewport_size({'width':w,'height':h});await page.goto((root/row['filename']).as_uri());await page.evaluate('document.fonts.ready')
    if state.startswith('personalCalendar'):
     await page.evaluate("(()=>{const e=document.querySelector('.album-heading'),pane=document.querySelector('.personal-split>.profile-album');if(pane)pane.scrollTop+=e.getBoundingClientRect().top-pane.getBoundingClientRect().top;else window.scrollTo(0,e.getBoundingClientRect().top+scrollY-80)})()")
    if state in ['personalCalendarSigned','personalCalendarError']:
     await page.evaluate("(()=>{const pane=document.querySelector('.personal-split>.profile-album');const e=document.querySelector('.daily-checkin'),delta=e.getBoundingClientRect().top-innerHeight*.57;if(pane)pane.scrollTop+=delta;else window.scrollBy(0,delta)})()")
    path=Path(temp)/(state+'-'+str(w)+'.png');await page.screenshot(path=str(path));return path
   for name,items in boards.items():
    canvas=Image.new('RGB',(1580,910),'#edf1eb');draw=ImageDraw.Draw(canvas)
    for i,(state,label) in enumerate(items):
     path=await capture(state,365,814);x=20+i*390;draw.text((x,12),label,font=font,fill='#294c35');draw.text((x,39),'Implemented layout / fictional review data',font=small,fill='#819181');canvas.paste(Image.open(path),(x,74))
    canvas.save(out/(name+'.png'))
   for state,w,h,label in [('chat',940,666,'chat-dual-half'),('group',1108,776,'group-trifold-thirds'),('groupSettings',940,666,'settings-dual'),('groupAvatarCrop',940,666,'crop-dual'),('personalCalendar',1108,776,'calendar-trifold')]:
    path=await capture(state,w,h);Image.open(path).save(out/(label+'.png'))
   await page.emulate_media(color_scheme='dark')
   for name,items in {'night-messaging-board':[('inbox','01 / Night inbox'),('chat','02 / Night private conversation'),('groupSettings','03 / Night group settings'),('groupAvatarCrop','04 / Night crop controls')],'night-profile-board':[('personalHome','01 / Night profile'),('personalCalendar','02 / Night glass calendar'),('personalDetailAudio','03 / Night audio observation'),('personalSettings','04 / Night settings')]}.items():
    canvas=Image.new('RGB',(1580,910),'#101e19');draw=ImageDraw.Draw(canvas)
    for i,(state,label) in enumerate(items):
     path=await capture(state,365,814);x=20+i*390;draw.text((x,12),label,font=font,fill='#dce7d7');draw.text((x,39),'System dark theme / source projection',font=small,fill='#a4b59f');canvas.paste(Image.open(path),(x,74))
    canvas.save(out/(name+'.png'))
   await page.emulate_media(color_scheme='light')
   items=[('inbox','01 / Cover groups'),('inboxDirect','02 / Cover direct messages'),('chatVoice','03 / Cover dictation'),('groupSettings','04 / Cover group settings')];canvas=Image.new('RGB',(1430,430),'#edf1eb');draw=ImageDraw.Draw(canvas)
   for i,(state,label) in enumerate(items):
    path=await capture(state,327,327);x=18+i*353;draw.text((x,15),label,font=font,fill='#294c35');draw.text((x,43),'Short available window / 327 x 327',font=small,fill='#819181');canvas.paste(Image.open(path),(x,78))
   canvas.save(out/'short-window-board.png');await browser.close()
 print(str(out))
asyncio.run(main())
