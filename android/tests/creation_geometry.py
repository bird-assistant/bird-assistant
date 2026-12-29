"""Profile-independent geometry and image request invariants of the bundled renderer."""
import os
from playwright.sync_api import sync_playwright
from fixtures import handler, mock

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-gpu'])
    p=browser.new_page(viewport={'width':393,'height':852},locale='zh-CN')
    p.route('**/*',handler)
    p.add_init_script(mock)
    p.goto('https://appassets.androidplatform.net/index.html')
    p.wait_for_selector('.hero')
    result=p.evaluate("""()=>{
      const P=PaperKit,fail=[];
      let tested=0,pages=0;
      for(const style of ['nature','minimal','magazine'])for(const ratio of ['3:4','1:1','4:3']){
       for(let n=1;n<=6;n++){
        const assets=Array.from({length:n},(_,i)=>({src:'local/'+(''+i).repeat(36)+'.jpg',persisted:true,
          width:[1200,600,800,1080,1100,900][i],height:[675,960,800,810,620,1400][i],label:'观察 '+(i+1)}));
        const cover=P.makeJournal(assets,'湖边的清晨',ratio,style);
        try{
          if(!P.composePage(cover,{},true))throw Error('cover');
          const book=StoryBook.build(cover,assets,cover.title,ratio,style);
          if(!P.validJournal(book)||book.pages.length!==n+1||!StoryBook.canExpand(book,cover))throw Error('starter');
          const ids=cover.elements.filter(e=>e.type==='photo').map(e=>e.id).slice(0,4);
          const result={captions:ids.map(id=>({id,text:'岸边的倒影',note:'一圈圈波纹从水面散开，远处的树影被分成了小块。'}))};
          const expanded=StoryBook.expand(book,cover,{ids,result});
          if(expanded.changed.length!==ids.length||!P.validJournal(expanded.next))throw Error('expanded');
          for(const leaf of expanded.next.pages.slice(1)){
            const e=leaf.elements.find(x=>x.type==='photo'),t=Math.abs(e.rotation)*Math.PI/180;
            const w=e.w*Math.cos(t)+e.h*Math.sin(t),h=e.h*Math.cos(t)+e.w*Math.sin(t);
            const x=e.x+e.w/2,y=e.y+e.h/2;
            if(x-w/2<0||y-h/2<0||x+w/2>book.width||y+h/2>book.height)throw Error('clipped photo');
            const title=P.journalHeading(leaf);
            if(P.textLayout(title,book).overflow)throw Error('overflow');
            pages++;
          }
          tested++;
        }catch(e){fail.push([style,ratio,n,e.message]);}
       }
      }
      return {tested,pages,fail};
    }""")
    print(result,flush=True)
    assert result==dict(tested=54,pages=189,fail=[])
    assert p.evaluate("""async()=>{
      const P=PaperKit,ImageImpl=window.Image,loads=[];
      try{
        P.clearImages();
        window.Image=class {set src(path){this.path=path;loads.push(this)}};
        const render={elements:['a','b','a','c','d'].map(src=>({type:'photo',src:src+'.jpg'}))};
        P.warmJournal(null,render);P.warmJournal(null,render);
        if(loads.length!==3||loads.map(i=>i.path).join(',')!=='a.jpg,b.jpg,c.jpg')return false;
        const one=P.loadCanvasImage(null,'a.jpg');
        if(loads.length!==3)return false;
        loads[0].onload();
        if(await one!==loads[0])return false;
        loads[1].onerror();
        const retry=P.loadCanvasImage(null,'b.jpg');
        loads[3].onload();
        if(await retry!==loads[3])return false;
        P.clearImages();
        const fresh=P.loadCanvasImage(null,'c.jpg');
        loads[2].onerror();
        if(fresh!==P.loadCanvasImage(null,'c.jpg'))return false;
        loads[4].onload();
        return (await fresh)===loads[4]&&loads.length===5;
      }finally{window.Image=ImageImpl;P.clearImages();}
    }""")
    print('Bounded, deduplicated image warm-up, retry, stale failure and cache clearing passed.')
    browser.close()
