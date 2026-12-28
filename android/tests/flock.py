"""Exercise paired contacts without sending requests or messages to any live account."""
from pathlib import Path
import os
from playwright.sync_api import sync_playwright
from fixtures import assets, mock, handler
from field_samples import seed, account
out=assets.parent/'flock'
out.mkdir(exist_ok=True)
extra="""()=>{
 const base=Field.social,me='bird_'+'1'.repeat(32),peer='bird_'+'2'.repeat(32),target='bird_'+'d'.repeat(32);
 const room='group_'+'3'.repeat(32),requested='group_'+'5'.repeat(32);
 const people=[{id:peer,nickname:'南枝',handle:'nanzhi',avatar:'bird-kingfisher',relationship:'incoming'},
 {id:target,nickname:'荷塘听风',handle:'wind',avatar:'bird-greattit',relationship:'friends'},
 {id:'bird_'+'e'.repeat(32),nickname:'沿着荷塘走到图书馆的小小观鸟人',handle:'lotus',avatar:'bird-egret',relationship:'friends'}];
 const groups=[{id:room,name:'水木清华 · 周末观鸟',owner:me,state:'joined',memberCount:2},
 {id:requested,name:'湖畔晨鸟',state:'invited',memberCount:4}];
 const myself={id:me,nickname:'听风',avatar:'bird-robin',handle:'tingfeng'};
 const other={id:'bird_'+'f'.repeat(32),nickname:'林间',avatar:'bird-sparrow',handle:'lin'};
 const p={...publicSample,title:'西岸的第一对鸳鸯'};
 let showcase={layout:{status:'',tags:['湿地观鸟','手帐记录'],works:[],theme:'forest',focus:40},items:[]};
 let muted=false;
 Field.social=(op,q,t)=>{
  const v=JSON.parse(q),x=people.find(p=>p.id===v.id)|| (v.id===me?myself:other);
  let ans;
  if(op==='findPeople')ans={items:v.q==='old'?[people[0]]:[other]};
  else if(op==='friends')ans={items:people.filter(p=>p.relationship!=='none')};
  else if(op==='groups')ans={items:groups};
  else if(op==='blocks')ans={items:[other]};
  else if(op==='member')ans={profile:{...x,bio:'喜欢在清晨沿着荷塘散步，等第一声鸟鸣。',level:6,levelName:'林间行者'},relationship:x.relationship||'none',registered:true,showBookmarks:x.id!==other.id,posts:[p,{...p,title:'冬日的普通翠鸟'}],bookmarks:[],canMessage:x.id!==me&&x.id!==other.id,showcase};
  else if(op==='friend'){
   if(!window.refuse)x.relationship=({request:'outgoing',accept:'friends',decline:'none',remove:'none'})[v.action];
   ans={relationship:x.relationship};
  }else if(op==='membership'){groups.find(g=>g.id===v.id).state=v.action==='accept'?'joined':'left';ans={ok:true};}
  else if(op==='newRoom'){ans={id:'group_'+'7'.repeat(32)};groups.push({...ans,name:v.name,owner:me,state:'joined',memberCount:1});}
  else if(op==='thread'&&v.id.startsWith('group_'))ans={...groups.find(g=>g.id===v.id),members:[myself],items:[]};
  else if(op==='renameRoom'){const g=groups.find(g=>g.id===v.id);if(v.expectedName!==g.name)throw Error('stale');g.name=v.name;ans=g;}
  else if(op==='invite')ans={invited:true};
  else if(op==='mute'||op==='reminders'){if(op==='mute')muted=v.muted;ans={muted};}
  else if(op==='activity')ans={items:[{post:p.id,nickname:'林间',body:'拍得好！'}],identifications:[]};
  else if(op==='showcase')ans=showcase={layout:v,items:[p]};
  else if(op==='block')ans={blocked:v.on};
  else return base(op,q,t);
  window.logOps.push([op,v]);
  const r=JSON.stringify(window.refuse?{error:409}:{result:ans});
  setTimeout(()=>receive('account'+t,r),v.q==='old'?400:12);
 };
}"""
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-gpu'])
 for w,h,dark in [(393,852,False),(320,568,True),(812,375,False),(412,850,True)]:
  p=b.new_page(viewport={'width':w,'height':h},has_touch=True,is_mobile=True,locale='zh-CN')
  err=[];p.on('pageerror',lambda e:err.append(str(e)));p.route('**/*',handler);p.add_init_script(mock)
  p.set_default_timeout(9000)
  p.goto('https://appassets.androidplatform.net/index.html');p.wait_for_selector('.hero')
  ev=p.evaluate
  ev(seed);ev(account);ev(extra)
  if dark:ev('patch({dark:true});render()')
  def click(key):p.locator('[data-act="'+key+'"]').first.click()
  def fl(k):click('fl:'+k)
  def wait(q):p.wait_for_selector(q)
  def shot(name):
   p.wait_for_timeout(210)
   p.screenshot(path=out/f'{w}-{name}.png')
   assert ev("document.documentElement.scrollWidth<=innerWidth"),name
   assert not err,err
  click('chat');click('connect');wait('.feed-entry');click('so:inbox');p.click('[data-act="so:auth,pair"]');p.fill('#pairCode','A3B4C5D6E7F8');click('so:pair')
  wait('.avatar-entry');click('so:inbox');wait('.fl-links');shot('inbox')
  fl('contacts');wait('#fl-find');shot('contacts')
  def search(q):
   p.fill('#fl-find input',q);p.press('#fl-find input','Enter')
  search('old');search('林间');wait('#fl-results .fl-row');p.wait_for_timeout(420)
  assert '林间' in p.inner_text('#fl-results')
  p.locator('#fl-results button').first.click();wait('.fl-id')
  assert not p.locator('[data-act="fl:chat"],[data-act="fl:tab,saved"]').count()
  p.locator('.fl-id button').first.click();ev("window.refuse=true");p.locator('.sheet .primary').click();wait('#toast:not(:empty)')
  assert not ev("logOps.some(([k])=>k==='send')")
  ev("window.refuse=false");p.locator('.sheet .primary').click();wait('.fl-id small:text("已申请")');click('back');wait('#fl-find')
  p.locator('.fl-focus .round').last.click();p.wait_for_selector('.fl-focus',state='detached')
  fl('info,bird_'+'2'*32);wait('.fl-id');shot('profile')
  fl('tab,saved');wait('.fl-hint');fl('chat');wait('#compose');p.fill('#compose','留住这条草稿')
  if h>460:
   p.locator('.fl-room-detail').first.click();wait('.fl-id');click('back')
   assert p.input_value('#compose')=='留住这条草稿'
  click('back');wait('.fl-id');click('back');wait('#fl-find')
  fl('tab,rooms');p.locator('.fl-focus button').last.click();p.wait_for_selector('.fl-focus',state='detached')
  fl('new');p.fill('#fl-name','新群');fl('do,newRoom');wait('[data-act="fl:settings"]');shot('group')
  fl('settings');wait('#fl-mute button');fl('rename');p.fill('#fl-name','清华晨鸟');fl('do,renameRoom');wait('text=清华晨鸟')
  p.locator('[data-act^="fl:ask,invite,"]').first.click();p.locator('.sheet .primary').click();wait('small:text("已邀请")')
  click('back');wait('.fl-tabs');click('back');wait('.fl-links');fl('me');fl('edit');wait('#fl-status')
  p.select_option('#fl-status','正在观鸟');p.locator('[name="work"]').first.check();shot('edit');fl('do,showcase');wait('.fl-tags span:text("正在观鸟")')
  click('back');wait('.fl-links');fl('events');wait('text=拍得好！')
  assert not err,err
  assert ev("!(localStorage.data||'').includes('清华晨鸟')&&!(localStorage.data||'').includes('留住这条草稿')")
  print(w,'contacts, search order, permissions, chat drafts, group, showcase and activity passed',flush=True);p.close()
 b.close()
