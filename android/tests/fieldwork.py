"""Local assets, opt-in planning, guide and identification poll with synthetic service results."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
from fixtures import assets, handler, mock
from field_samples import seed, account
out=assets.parent/'fieldwork'
out.mkdir(exist_ok=True)
media=(Path(__file__).parent/'media_samples.js').read_text()
transport="""()=>{
 const fallback=Field.social;
 Field.play=(path,video)=>window.played=path;
 Field.pickMedia=()=>{};
 Field.stageLocal=(type,src)=>{
  window.staged={type,src};
  receive('attachment','a'.repeat(36));
 };
 window.samplePoll={candidates:[{id:'aix',name:'鸳鸯',votes:1}],total:1,mine:null,owner:true,result:null};
 const item={name:'鸳鸯',scientific:'Aix galericulata',id:'aix'};
 Field.social=(op,raw,t)=>{
  const v=JSON.parse(raw);
  let value;
  if(op==='speciesList')value={items:[item],source:'AviList'};
  else if(op==='speciesGuide')value={...item,guide:{mark:'雄鸟两侧有扇形橙色饰羽。',photos:[{credit:'示例图',license:'测试素材'}]}};
  else if(op==='capabilities')value={owner:SocialUI.memberId(),clipsEnabled:true};
  else if(op==='tripPlan')value={turn:'a'.repeat(32),engine:'public-records',answer:'先沿湖岸观察水面，再沿林缘步行。',referenceMap:[{km:2,name:'荷塘',precisionLabel:'区域参考点'}],
     weatherCards:[{area:'荷塘',available:true,hours:[{hour:'07:00',temp:1,wind:2,rain:0},{hour:'08:00',temp:3,wind:2.5}]}],sources:[{label:'测试鸟讯'}]};
  else if(op==='birdChoice'){
   value=samplePoll;
   if(v.action==='resolve')value.result=value.candidates[0];
   else {value.mine=v.action==='retract'?null:v.species;value.candidates[0].votes=value.total=value.mine?2:1;}
  }else return fallback(op,raw,t);
  logOps.push([op,v]);
  setTimeout(()=>receive('account'+t,JSON.stringify({result:value})),window.slow||10);
 };
}"""
def serve(route):
 url=route.request.url
 if '/local/' in url or '/staged/' in url or '/api/v1/species/' in url:
  route.fulfill(path=assets/('common-kingfisher.jpg' if 'cccccc' in url else 'mandarin-water.jpg'),content_type='image/jpeg')
 else:handler(route)
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-gpu'])
 for w,h,dark in [(393,852,False),(320,568,True),(812,375,True)]:
  p=b.new_page(viewport={'width':w,'height':h},locale='zh-CN',is_mobile=True,has_touch=True)
  errors=[];p.on('pageerror',lambda e:errors.append(str(e)));p.route('**/*',serve);p.add_init_script(mock)
  p.set_default_timeout(16500);ev=p.evaluate
  p.goto('https://appassets.androidplatform.net/index.html');p.wait_for_selector('.hero')
  ev(seed);ev(account);ev(transport);ev(media)
  if dark:ev('patch({dark:true});render()')
  def click(k):p.locator('[data-act="'+k+'"]').first.click()
  def wait(q):p.wait_for_selector(q)
  def shot(name):
   p.wait_for_timeout(255)
   p.screenshot(path=out/f'{w}-{name}.png')
   assert ev('innerWidth')==w and ev("document.documentElement.scrollWidth<=innerWidth"),name
   assert not errors,errors
  # Simulate adjustResize while the IME composes Chinese text. No explicit
  # scroll calls after resizing, so a hidden active field fails the check.
  def ime(selector,text):
   p.locator(selector).click()
   reduced=max(215,h-(325 if h>620 else 240))
   p.set_viewport_size(dict(width=w,height=reduced))
   # Select within the text field. On an empty mobile textarea Ctrl+A can select the entire page.
   p.locator(selector).evaluate('el=>el.select()')
   p.keyboard.insert_text(text)
   p.wait_for_function("""id=>{
    const e=document.querySelector(id),r=e.getBoundingClientRect()
    return document.activeElement===e && r.top>=-1 && r.bottom<=innerHeight+1 &&
     document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)===e
   }""",arg=selector)
   shot('keyboard-'+selector[1:])
   p.locator(selector).blur()
   p.set_viewport_size(dict(width=w,height=h))
   p.wait_for_function('h=>innerHeight===h',arg=h)
   assert p.input_value(selector)==text
  click('user');click('asset:open');shot('media')
  click('asset:filter,audio');assert p.locator('.asset-grid button').count()==2
  ime('#asset-q','晨鸣');assert p.locator('.asset-grid button').count()==1
  click('asset:select,2');click('asset:play');assert ev("played.endsWith('.m4a')")
  click('asset:note');wait('#memoBody');p.fill('#memoBody','素材复用测试');click('memo:close')
  assert ev('data.memos[0].attachments[0].src===played')
  ev("LocalMedia.act('open')");assert p.locator('.asset-grid button').count()==5
  ev('patch({draft:fresh()});window.beforeDraft=JSON.stringify(data.draft)')
  click('asset:select,1');wait('.asset-preview img')
  click('asset:observe');assert ev("page==='media'&&beforeDraft===JSON.stringify(data.draft)")
  ev("patch({draft:null})");click('asset:observe');wait('#place')
  assert ev("data.draft.width>0&&data.draft.height>0")
  ev("patch({draft:null});go('journal',true)");wait('.front[data-ready=yes]')
  click('sd:copySample');click('sd:sample');wait('#artboard[data-ready=yes]')
  ev("act('sd:clips')");click('asset:clips');wait('.asset-grid');shot('picker')
  p.locator('.asset-grid button').first.click();ev('back()');wait('.asset-grid')
  p.locator('.asset-grid button').first.click();click('asset:use')
  assert ev('PaperKit.journalMedia(data.books[0]).some(x=>x.src===played)')
  ev("act('sd:undo')");assert ev('!PaperKit.journalMedia(data.books[0]).some(x=>x.src===played)')
  ev("Studio.finish();go('home',true)");click('chat');click('connect');wait('.feed-entry');click('so:inbox')
  p.click('[data-act="so:auth,pair"]');p.fill('#pairCode','A3B4C5D6E7F8');click('so:pair');wait('.avatar-entry')
  click('so:compose');p.fill('#discussionText','先看一下');click('so:attach');wait('[data-act="so:pick,video"]');click('asset:send')
  click('asset:filter,video');p.locator('.asset-grid button').first.click();wait('.asset-warning');shot('send');click('asset:use')
  assert ev("staged.src.endsWith('mp4')&&staged.type==='video'&&!logOps.some(([op])=>op==='upload'||op==='publish')")
  assert p.input_value('#discussionText')=='先看一下'
  ev("chosen=166;go('bird',true)");click('desk:guide,166');wait('.guide-roll img')
  assert not p.locator('#online-guide .box:empty').count()
  assert 'RSPB' not in p.locator('#online-guide').inner_text()
  shot('guide');click('close')
  ev("patch({plan:{point:[39.98731,116.3321],where:'测试地址勿上传',date:dateNow(),goal:'鸳鸯',done:[]}});go('plan',true)")
  click('desk:trip');wait('#ask-trip');assert ev("!logOps.some(([op])=>op==='tripPlan')")
  click('desk:ask');wait('.desk-hours');shot('advice')
  assert ev("""()=>{const x=logOps.find(([k])=>k==='tripPlan')[1];return x.latitude===40&&x.longitude===116.3&&x.species===''&&x.question.includes('鸳鸯')&&!JSON.stringify(x).includes('测试地址')}""")
  ime('#ask-trip','按照上面的建议，能不能减少步行距离？'*5);click('desk:ask');p.wait_for_function("logOps.some(([k,x])=>k==='tripPlan'&&x.parentTurn)")
  click('close');assert p.input_value('#where')=='测试地址勿上传'
  ev("""()=>{netPage=publicSample.id;network[netPage]={...publicSample,identificationHelp:true,poll:samplePoll};go('post',true)}""")
  click('desk:species');p.fill('#ballot-form input','鸳鸯');p.press('#ballot-form input','Enter');click('desk:nominate,0');click('desk:submit')
  wait('[data-act="desk:retract"]');shot('vote')
  click('desk:retract');click('desk:submit');p.wait_for_selector('.sheet',state='detached')
  click('desk:resolve,0');click('desk:submit');wait('text=楼主已采纳 · 鸳鸯')
  assert not p.locator('[data-act="desk:species"]').count()
  assert not errors,errors
  print(w,'reuse, rollback, stage, guide, private planning, follow-up and poll passed',flush=True)
  p.close()
 b.close()
