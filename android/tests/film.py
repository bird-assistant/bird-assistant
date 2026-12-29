"""Exercise explicit movie consent, actual page rendering, job recovery and download on fixture transport."""
from playwright.sync_api import sync_playwright
from fixtures import assets, mock, handler
from field_samples import seed,account
from pathlib import Path
import base64
import json
import os
import struct

out=assets.parent/'film'
out.mkdir(exist_ok=True)
bridge="""()=>{
 const original=Field.social;
 window.transfers=[];window.rasters=[];
 window.job={title:'清晨的鸳鸯',id:'movie_'+'3'.repeat(32),version:1,state:'queued',progress:35,
             created:'2026-12-28',duration:10,bytes:1570000,width:540,height:720};
 Field.social=(op,args,t)=>{
  const reply=result=>setTimeout(()=>receive('account'+t,JSON.stringify({result})),45);
  if(op==='movieCaps')return reply({enabled:!window.disabled,owner:SocialUI.memberId(),version:1,maxSide:720,playbackFileVersion:3});
  if(op==='movieList')return reply({items:[job]});
  if(op==='movieStatus')return reply({...job,state:'ready'});
  if(op==='movieRemove'){job.state='cancelled';return reply(job);}
  return original(op,args,t);
 };
 Field.insert=()=>{};
 Field.filmLayer=(ticket,n,data)=>{rasters[n]=data;return true;};
 Field.film=(op,ticket,body)=>{
  transfers.push([op,ticket,body?JSON.parse(body):null]);
  if(op==='upload')setTimeout(()=>receive('film'+ticket,JSON.stringify(job)),90);
  if(op==='download')setTimeout(()=>receive('film'+ticket,'saved'),80);
 };
}"""
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-gpu'])
    for w,h,dark in [(393,852,False),(320,568,True),(812,375,False),(673,791,True)]:
        p=b.new_page(viewport={'width':w,'height':h},is_mobile=True,has_touch=True,locale='zh-CN')
        p.route('**/*',handler)
        p.set_default_timeout(6200)
        p.add_init_script(mock)
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.goto('https://appassets.androidplatform.net/index.html');p.wait_for_selector('.hero')
        ev=p.evaluate
        ev(seed);ev(account);ev(bridge)
        if dark:ev('patch({dark:true});render()')
        def tap(key):
            assert not errors,errors
            p.locator('[data-act="'+key+'"]:visible').first.click()
            assert not errors,errors
        def shot(name):
            p.wait_for_timeout(220)
            p.screenshot(path=out/f'{w}-{name}.png')
            assert ev("document.documentElement.scrollWidth<=innerWidth&&[...document.querySelectorAll('#film-job')].every(el=>el.scrollWidth<=el.clientWidth+1)")
        def ready():p.wait_for_selector('#artboard[data-ready=yes]')
        tap('chat');tap('connect');tap('so:account');tap('so:auth,pair');p.fill('#pairCode','A3CD EFGH JKLM')
        tap('so:pair');p.wait_for_selector('.avatar-entry')
        ev("patch({records:[{...fresh(),id:'m1',photo:'mandarin-water.jpg',width:1200,height:800,name:'鸳鸯'}]})")
        tap('journal');tap('sd:new');tap('sd:check.0');p.fill('#bookTitle','清晨的鸳鸯');tap('sd:create');ready()
        tap('sd:text');p.fill('#kitBody','河岸边，芦苇丛里有一只鸳鸯。');tap('sd:write')
        tap('sd:pages');tap('sd:add');ready()
        if w!=320:
            ev("Studio.reuse({type:'photo',src:'common-kingfisher.jpg',width:1200,height:800})")
        if w==320:
            ev("act('sd:clips');act('sd:import.video')")
            ev("""receive('insert',JSON.stringify({type:'video',src:'local/'+'a'.repeat(36)+'.mp4',
              media:{version:1,duration:6,start:1,end:4,loop:false,muted:false,format:'mp4',poster:'summer-palace.jpg',title:'未选信息'}}))""")
            ready()
        tap('sd:text');p.fill('#kitBody','抬头时，岸边还停着一只翠鸟。');tap('sd:write')
        assert ev('''PaperKit.journalPages(data.books[0]).every(p=>{
          const img=p.elements.find(e=>e.type==='photo'||e.type==='video');
          const caption=p.elements.filter(e=>e.type==='text').at(-1);
          return !!img && !!caption && (caption.y>=img.y+img.h+10||caption.y+caption.h<=img.y-10);
        })'''),ev("PaperKit.journalPages(data.books[0]).map(p=>p.elements.map(e=>[e.type,e.x,e.y,e.w,e.h]))")
        ev("act('sd:done')");ready();shot('reader')
        tap('sd:film');p.wait_for_selector('#film-seconds')
        p.select_option('#film-seconds','8');shot('scope')
        assert ev('!transfers.length&&!rasters.length')
        tap('film:run')
        try:p.wait_for_selector('#film-job strong')
        except Exception:
            print(p.inner_text('#film-job'),errors,flush=True);raise
        shot('queued')
        package=ev('transfers[0][2]')
        assert package['seconds']==8 and package['consent']
        text=json.dumps(package,ensure_ascii=False)
        assert '河岸边' not in text and '未选信息' not in text and 'summer-palace.jpg' not in text
        rasters=ev('rasters')
        assert len(rasters)==(3 if w==320 else 2)
        for i,encoded in enumerate(rasters):
            source=base64.b64decode(encoded)
            assert source[:4]==b'\x89PNG' and max(struct.unpack('>II',source[16:24]))==720
            if w==393:(out/f'{i}.png').write_bytes(source)
        if w==393:(out/'manifest.json').write_text(text)
        tap('close')
        tap('sd:film');tap('film:list');tap('film:status,movie_'+'3'*32)
        p.wait_for_selector('[data-act="film:download"]');shot('save')
        tap('film:download');p.wait_for_selector('#film-job',state='detached')
        assert ev("transfers.at(-1)[0]==='download'")
        ev('window.disabled=true');tap('sd:film')
        p.get_by_text('视频制作服务暂未开放。').wait_for()
        tap('film:list');tap('film:status,movie_'+'3'*32);tap('film:remove')
        assert ev("job.state==='queued'")
        tap('film:delete');p.get_by_text('还没有视频任务').wait_for()
        assert not errors,errors
        print(w,'consent, layered PNG raster, job recovery, disabled service, download and removal passed',flush=True)
        p.close()
    b.close()
