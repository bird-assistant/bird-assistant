import asyncio,json,argparse,tempfile
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
from playwright.async_api import async_playwright
parser=argparse.ArgumentParser(description='Capture actual source projections for the 0.4.32 profile/social checkpoint.')
parser.add_argument('personal_directory');parser.add_argument('studio_directory');parser.add_argument('output_directory');parser.add_argument('--tools-directory');parser.add_argument('--composer-directory');parser.add_argument('--pair-directory');parser.add_argument('--browser',default='/usr/bin/chromium')
args=parser.parse_args();personal=Path(args.personal_directory).resolve();studio=Path(args.studio_directory).resolve();deliver=Path(args.output_directory).resolve();deliver.mkdir(parents=True,exist_ok=True);temporary=tempfile.TemporaryDirectory(prefix='bird-review-0432-');out=Path(temporary.name)
font=ImageFont.truetype('DejaVuSans.ttf',17);small=ImageFont.truetype('DejaVuSans.ttf',13)
def source_for(state):
 if state in ['compose','composePhotos','postWriting'] and args.composer_directory:return Path(args.composer_directory).resolve()
 if state in ['reviewBoth','reviewBothAudio'] and args.pair_directory:return Path(args.pair_directory).resolve()
 if state in ['noteList','noteEdit','noteTrash','backupReady','cloudReady'] and args.tools_directory:return Path(args.tools_directory).resolve()
 return studio if state in ['composePhotos','threadedPost','threadedPostExpanded','reviewBoth','reviewBothAudio'] else personal

boards={
'profile-board':[('personalHome','01 / My field page'),('personalCalendar','02 / Observation calendar'),('personalPlaces','03 / Saved places'),('personalSettings','04 / Preferences')],
'profile-tools-board':[('personalLocalEdit','01 / Local identity'),('personalCrop','02 / Avatar crop'),('personalHistory','03 / Private observations'),('personalDetail','04 / Original record')],
'account-board':[('accountLogin','01 / WeChat entry'),('accountRegister','02 / Registration'),('accountEdit','03 / Account editing'),('accountPrivacy','04 / Privacy choices')],
'social-board':[('inbox','01 / Conversations'),('friendsRequests','02 / Friend requests'),('groups','03 / Group list'),('chat','04 / Private conversation')],
'messaging-board':[('group','01 / Group thread'),('groupSettings','02 / Group settings'),('chatTools','03 / Share a card'),('forward','04 / Forward a public post')],
'discovery-board':[('externalGallery','01 / External records'),('externalTimeline','02 / Observation timeline'),('birdLibrary','03 / Bird glossary'),('growth','04 / Existing badges')],
'personal-utilities-board':[('noteList','01 / Field notes'),('noteEdit','02 / Writing a note'),('backupReady','03 / Local backup'),('cloudReady','04 / Private sync')],
'forum-pair-board':[('composePhotos','01 / Full image and thumbnails'),('threadedPost','02 / Replies and pinned comment'),('threadedPostExpanded','03 / Expanded reply group'),('reviewBoth','04 / Photo with audio evidence')]
}
async def capture(page,source,state,w,h,post=None):
 rows=json.loads((source/('studio-review-manifest.json' if (source/'studio-review-manifest.json').exists() else 'personal-review-manifest.json')).read_text());r=next(x for x in rows if x['state']==state and x['width']==w and x['height']==h and not x.get('safeBottom'))
 await page.set_viewport_size({'width':w,'height':h});await page.goto((source/r['filename']).as_uri());await page.evaluate('document.fonts.ready')
 if state in ['threadedPost','threadedPostExpanded']:await page.evaluate("(()=>{const e=document.querySelector('.pinned-reply,.reply-thread');window.scrollTo(0,e.getBoundingClientRect().top+scrollY-90)})()")
 if state=='personalCalendar':await page.evaluate("(()=>{const e=document.querySelector('.album-heading');window.scrollTo(0,e.getBoundingClientRect().top+scrollY-90)})()")
 if state=='accountPrivacy':
  # The privacy choices are in the actual account edit form.
  edit=next(x for x in rows if x['state']=='accountEdit' and x['width']==w and x['height']==h and not x.get('safeBottom'));await page.goto((source/edit['filename']).as_uri());await page.evaluate('document.fonts.ready');await page.evaluate("window.scrollTo(0,document.querySelector('.account-form>.line').getBoundingClientRect().top+scrollY-100)")
 if post:await page.evaluate(post)
 path=out/(state+'-'+str(w)+'.png');await page.screenshot(path=str(path));return path
async def main():
 async with async_playwright() as pw:
  b=await pw.chromium.launch(executable_path=args.browser,args=['--no-sandbox','--allow-file-access-from-files']);page=await b.new_page(reduced_motion='reduce')
  for name,items in boards.items():
   for state,label in items:await capture(page,source_for(state),state,365,814)
   im=Image.new('RGB',(1580,910),'#edf4ee');d=ImageDraw.Draw(im)
   for i,(state,label) in enumerate(items):x=20+i*390;d.text((x,12),label,font=font,fill='#315a3e');d.text((x,39),'Actual source / fixture content',font=small,fill='#819586');im.paste(Image.open(out/(state+'-365.png')),(x,74))
   im.save(deliver/(name+'.png'))
  for state,w,h,source,name in [('personalHome',1108,776,'personal','profile-trifold'),('personalStudio',940,666,'personal','profile-studio-dual'),('chat',940,666,'personal','chat-dual'),('group',1108,776,'personal','group-trifold'),('reviewBoth',940,666,'studio','photo-audio-dual'),('reviewBothAudio',365,814,'studio','audio-photo-phone')]:
   path=await capture(page,source_for(state),state,w,h);Image.open(path).save(deliver/(name+'.png'))
  shorts=[('personalHome','01 / Cover profile'),('chatTools','02 / Cover chat tools'),('personalStudio','03 / Cover profile studio'),('groupSettings','04 / Cover group settings')]
  im=Image.new('RGB',(1430,430),'#edf4ee');d=ImageDraw.Draw(im)
  for i,(state,label) in enumerate(shorts):path=await capture(page,source_for(state),state,327,327);x=18+i*353;d.text((x,15),label,font=font,fill='#315a3e');d.text((x,43),'Short available window / 327 x 327',font=small,fill='#819586');im.paste(Image.open(path),(x,78))
  im.save(deliver/'short-window-board.png');await b.close()
 temporary.cleanup();print(str(deliver))
asyncio.run(main())
