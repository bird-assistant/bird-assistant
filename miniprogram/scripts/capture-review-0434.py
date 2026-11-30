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
 'messaging-board':[('inbox','01 / Groups and direct messages'),('friendsRequests','02 / Friend requests'),('groups','03 / Group invitations and list'),('chat','04 / Private conversation')],
 'voice-and-filters-board':[('inboxFriends','01 / Friends'),('inboxOthers','02 / Other senders'),('chatOther','03 / Non-friend conversation'),('chatVoiceReview','04 / Reviewed voice text')],
 'profile-tools-board':[('personalCalendar','01 / Observation and check-in'),('personalCalendarSigned','02 / Checked in today'),('personalSettings','03 / Settings and permissions'),('personalPlaces','04 / Compact saved places')],
 'editor-and-avatar-board':[('groupSettings','01 / Owner group settings'),('groupAvatarCrop','02 / Square group-avatar crop'),('chatMultiLine','03 / Growing message input'),('chatLongInput','04 / Five-line input limit')],
 'remaining-routes-board':[('friends','01 / Friends and private remarks'),('inboxGroupsCollapsed','02 / Collapsed groups'),('locationPickerSelected','03 / Selected location'),('locationPickerError','04 / Location permission recovery')],
 'recovery-board':[('inboxError','01 / Retained list after failure'),('inboxEmpty','02 / Empty conversations'),('personalCalendarError','03 / Check-in unavailable'),('personalDetailAudio','04 / Dated audio observation')]
}
async def main():
 with tempfile.TemporaryDirectory(prefix='bird-0434-shots-') as temp:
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
     path=await capture(state,365,814);x=20+i*390;draw.text((x,12),label,font=font,fill='#294c35');draw.text((x,39),'Actual source / fixture content',font=small,fill='#819181');canvas.paste(Image.open(path),(x,74))
    canvas.save(out/(name+'.png'))
   for state,w,h,label in [('inboxGroupsCollapsed',940,666,'inbox-dual-collapsed'),('inbox',940,666,'inbox-dual-half'),('inbox',1108,776,'inbox-trifold-thirds'),('chat',940,666,'chat-dual-half'),('group',1108,776,'group-trifold-thirds'),('groupVoiceReview',940,666,'group-voice-dual'),('personalCalendar',1108,776,'calendar-trifold')]:
    path=await capture(state,w,h);Image.open(path).save(out/(label+'.png'))
   items=[('inbox','01 / Cover groups'),('inboxDirect','02 / Cover direct messages'),('chatVoiceReview','03 / Cover speech input'),('groupSettings','04 / Cover group settings')];canvas=Image.new('RGB',(1430,430),'#edf1eb');draw=ImageDraw.Draw(canvas)
   for i,(state,label) in enumerate(items):
    path=await capture(state,327,327);x=18+i*353;draw.text((x,15),label,font=font,fill='#294c35');draw.text((x,43),'Short available window / 327 x 327',font=small,fill='#819181');canvas.paste(Image.open(path),(x,78))
   canvas.save(out/'short-window-board.png');await browser.close()
 print(str(out))
asyncio.run(main())
