"""Playwright runs the packaged UI. Only the native Android methods and two target boxes are fixtures."""
import os
from playwright.sync_api import sync_playwright
from fixtures import assets, mock, handler

out=assets.parent/'studio'
out.mkdir(exist_ok=True)
with sync_playwright() as engine:
    browser=engine.chromium.launch(executable_path=os.environ.get('CHROME','/usr/bin/chromium'),args=['--no-sandbox','--disable-gpu','--disable-dev-shm-usage'])
    p=browser.new_page(viewport={'width':393,'height':852},is_mobile=True,has_touch=True,locale='zh-CN')
    p.set_default_timeout(7800)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on("requestfailed",lambda r: errors.append(r.url))
    p.route('**/*',handler)
    p.route('**/local/temporary.jpg',lambda r:r.fulfill(path=assets/'mandarin-water.jpg',content_type='image/jpeg'))
    p.add_init_script(mock+"""
    window.removed=[];
    Field.remove=s=>removed.push(s);
    Field.insert=kind=>window.picked=kind;
    Field.playSegment=(...prefs)=>window.played=prefs;
    """)
    def click(a):
        p.locator('[data-act="'+a+'"]').first.click()
        assert not errors,errors
    def sd(a):click('sd:'+a)
    def ready():
        p.wait_for_selector('#artboard[data-ready=yes]')
        assert not errors,errors
    def shot(name):
        p.wait_for_timeout(260)
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),name
        p.screenshot(path=out/(name+'.png'))
    p.goto('https://appassets.androidplatform.net/index.html')
    p.wait_for_selector('.hero')
    click('focus')
    shot('focus')
    p.evaluate("""() => {
     Field.photo=k=>{window.selection=k;receive('cancel','')};
    }""")
    click('photo:live')
    assert p.evaluate("window.selection==='live'&& !busy")
    p.evaluate("""receive("photo",JSON.stringify({photo:'mandarin-water.jpg',width:1200,height:900,ranks:[[166,188]],
        targets:[{x:.23,y:.35,w:.52,h:.58,ranks:[[166,188]]},{x:.01,y:.05,w:.11,h:.16,ranks:[[567,50]]}]}))""")
    click('target:1')
    assert p.evaluate("data.draft.target===1 && data.draft.ranks[0][0]===567")
    click('target:0')
    click('pick:166')
    p.fill('#note','不应出现在手帐中的私人笔记')
    p.fill('#place','私人地点')
    click('commit')
    p.wait_for_selector('#journal[data-ready]')
    assert p.evaluate("!('targets' in data.records[0])")
    sd('record')
    sd('create')
    ready()
    assert p.evaluate("!JSON.stringify(data.books).includes('私人')")
    shot('single')
    click('back')
    click('back')
    # Saving an observation now returns to the profile album.
    click('journal')
    p.evaluate("""() => {
      const d=data.records[0];patch({records:[d,{...d,id:'y',name:'普通翠鸟',photo:'common-kingfisher.jpg'}]});render()
    }""")
    sd('new')
    sd('check.0')
    sd('check.1')
    p.fill('#bookTitle','冬日水岸')
    shot('new')
    sd('create')
    ready()
    assert p.evaluate("document.fonts.size>0 && PaperKit.validJournal(data.books[0])")
    shot('editor')
    sd('layout')
    sd('plan.r2');sd('plan.apply')
    ready()
    sd('layout')
    p.locator('#plan summary').click()
    sd('arrange')
    ready()
    shot('landscape')
    sd('undo')
    sd('layout')
    sd('plan.r0');sd('plan.apply')
    ready()
    sd('paper')
    shot('papers')
    sd('preset.1')
    ready()
    shot('gold')
    sd('ornament')
    shot('ornaments')
    sd('deco.1')
    ready()
    sd('adjust')
    p.locator('#rotate').fill('16')
    sd('adjusted')
    ready()
    assert p.evaluate("data.books[0].elements.slice(-1)[0].rotation===16")
    box=p.locator('#artboard').bounding_box()
    def point(x,y):return box['x']+x*box['width'],box['y']+y*box['height']
    p.mouse.move(*point(.5,.5))
    p.mouse.down()
    p.mouse.move(*point(.86,.82),steps=6)
    shot('drag')
    p.mouse.up()
    ready()
    assert p.evaluate("data.books[0].elements.slice(-1)[0].x>500")
    sd('layers')
    shot('layers')
    sd('select.'+p.evaluate("data.books[0].elements.find(e=>e.type==='photo').id"))
    sd('crop')
    p.locator('#mag').fill('1.4')
    p.locator('[data-frame=ok]').click()
    p.wait_for_selector('#framer',state='detached')
    assert p.evaluate("data.books[0].elements.find(e=>e.type==='photo').zoom===1.4")
    sd('text')
    p.fill('#kitBody','风起时，翠鸟落在枝头。')
    p.select_option('#bodyFont','3')
    p.check('#body0')
    p.locator('#bodySize').fill('42')
    shot('type')
    sd('write')
    ready()
    assert p.evaluate("data.books[0].elements.slice(-1)[0].bodyStyle.bold")
    sd('ink')
    shot('brush')
    original=p.evaluate("document.getElementById('ink-sample').toDataURL()")
    p.click('[data-color="#42748f"]')
    sd('brush.marker')
    assert p.evaluate("document.getElementById('ink-sample').toDataURL()")!=original
    p.click('#ink-save')
    p.mouse.move(*point(.22,.53))
    p.mouse.down()
    p.mouse.move(*point(.75,.53),steps=20)
    p.mouse.up()
    sd('stop')
    assert p.evaluate('data.books[0].strokes[0].points.length>2')
    sd('undo')
    assert p.evaluate('!data.books[0].strokes')
    sd('redo')
    ready()
    sd('pages')
    sd('duplicate')
    sd('pages')
    sd('add')
    sd('pages')
    shot('pages')
    sd('earlier')
    sd('pages')
    sd('removePage')
    sd('erasePage')
    assert p.evaluate('data.books[0].pages.length===2')
    sd('clips')
    sd('import.audio')
    assert p.evaluate("picked==='audio' && busy")
    p.evaluate("""receive('insert',JSON.stringify({type:'audio',src:'local/voice.m4a',
     media:{version:1,duration:3,start:0,end:3,loop:false,muted:false,format:'m4a',title:'现场声音'}}))""")
    sd('clips')
    sd('import.video')
    p.evaluate("""receive('insert',JSON.stringify({type:'video',src:'local/video.mp4',
     media:{version:1,duration:8,start:0,end:8,loop:false,muted:false,format:'mp4',poster:'summer-palace.jpg',title:'湖畔'}}))""")
    sd('segment')
    rail=p.locator('.cue-ruler').bounding_box()
    p.mouse.move(rail['x']-8,rail['y']+15);p.mouse.down()
    p.mouse.move(rail['x']+rail['width']*.33,rail['y']+12,steps=4);p.mouse.up()
    assert 2300<int(p.input_value('#cue-start'))<3300
    p.click('#cue-all')
    p.click('[data-edge="start"][data-ms="100"]')
    assert p.input_value('#cue-start')=='100'
    p.fill('#cue-title','水面上的风')
    for field,value in [('start',1600),('end',6100)]:
        p.eval_on_selector('#cue-'+field,"(e,x)=>{e.value=x;e.dispatchEvent(new Event('input'))}",value)
    p.click('#cue-loop')
    p.click('#cue-mute')
    shot('cue')
    p.click('#cue-audition')
    assert p.evaluate("played.join(',')==='local/video.mp4,true,1600,6100,true,true'")
    p.click('#cue-save')
    sd('undo')
    sd('segment')
    assert p.input_value('#cue-title')=='湖畔'
    click('close')
    sd('redo')
    sd('segment')
    assert p.input_value('#cue-title')=='水面上的风'
    p.click('#cue-all')
    p.click('#cue-audition')
    assert p.evaluate("played[2]===0 && played[3]===8000")
    click('close')
    sd('done')
    ready()
    shot('reader')
    p.locator('[data-act^="sd:play."]').last.click()
    assert p.evaluate("played.join(',')==='local/video.mp4,true,1600,6100,true,true'")
    p.locator('[data-act^="sd:play."]').first.click()
    assert p.evaluate("played[0]==='local/voice.m4a' && !played[1]")
    sd('send')
    sd('export')
    assert p.evaluate("sent[0]>10000 && !sent[1]")
    click('back')
    shot('shelf')
    p.reload()
    click('journal')
    sd('read.0')
    ready()
    sd('next')
    ready()
    sd('edit')
    saved=p.evaluate('localStorage.data')
    p.evaluate('window.fail=true')
    sd('ornament')
    sd('deco.0')
    assert p.evaluate('localStorage.data')==saved
    p.evaluate('window.fail=false')
    for w,h,dark in [(320,568,False),(393,852,True),(432,960,False),(720,600,True),(812,375,False),(1024,768,False)]:
        p.set_viewport_size(dict(width=w,height=h))
        p.evaluate('dark=>{patch({dark});render()}',dark)
        ready()
        shot('editor-'+str(w))
        sd('ink')
        shot('brush-'+str(w))
        click('close')
    click('back')
    sd('read.0')
    sd('more')
    sd('delete')
    sd('deleted')
    assert p.evaluate("data.bookBin.length===1 && !removed.includes('local/voice.m4a') && !removed.includes('local/video.mp4')")
    archived=p.evaluate("data.bookBin[0].id")
    p.evaluate("act('orig:bin')")
    click('orig:ask,'+archived)
    click('orig:purge,'+archived)
    click('close')
    assert p.evaluate("removed.includes('local/voice.m4a') && removed.includes('local/video.mp4') && data.books.length===1")
    assert not errors,errors
    sd('new')
    sd('gallery')
    assert p.evaluate("picked==='photo' && busy")
    p.evaluate("receive('cancel','')")
    sd('gallery')
    p.evaluate("receive('insert',JSON.stringify({type:'photo',src:'local/temporary.jpg',width:600,height:450}))")
    click('close')
    assert p.evaluate("removed.includes('local/temporary.jpg')")
    sd('new')
    p.fill('#bookTitle','湖畔小记')
    p.select_option('#bookRatio','2')
    sd('check.0')
    sd('gallery')
    p.evaluate("receive('insert',JSON.stringify({type:'photo',src:'summer-palace.jpg',width:1200,height:900}))")
    assert p.locator('#kit-count').text_content()=='2 / 6'
    sd('create')
    ready()
    assert p.evaluate("data.books[0].title==='湖畔小记' && data.books[0].ratio==='4:3' && data.books[0].elements.filter(o=>o.type==='photo').length===2")
    shot('mixed')
    click('back')
    sd('new')
    sd('create')
    ready()
    assert p.evaluate("data.books[0].elements.length===1 && data.books[0].elements[0].type==='text'")
    click('back')
    p.evaluate('''() => {
       const P=PaperKit;
       for(const style of ['nature','magazine','minimal'])
        for(const ratio of ['3:4','4:3','1:1'])
         for(let count=1;count<=6;count++){
           const assets=Array.from({length:count},(_,i)=>({
             label:'普通翠鸟',src:'local/keep.jpg',persisted:true,
             width:i%3===2?900:1200,height:i%3===2?1200:900
           }));
           const doc=P.makeJournal(assets,'湖边的冬天',ratio,style);
           const next=P.copy(doc);
           if(P.composePage(next,{},true))Object.assign(doc,next);
           if(!P.validJournal(doc)||doc.elements.filter(x=>x.type==='photo').length!==count)
             throw Error([style,ratio,count].join('/'));
           if(count===1){
             const initial=data.books;
             data.books=[doc,...initial];
             Studio.release(['local/keep.jpg']);
             if(removed.includes('local/keep.jpg'))throw Error('deleted shared media');
             data.books=initial;
           }
         }
       Studio.release(['local/keep.jpg','local/keep.jpg']);
       if(removed.filter(p=>p==='local/keep.jpg').length!==1)throw Error('last reference');
    }''')
    print('Passed 54 composition cases and shared photo retention.')
    print('Passed live entry, target switching, book creation, authoring, layers, ink history, clips, export, reopen, storage failure, deletion and 6 viewport checks.')
    browser.close()
