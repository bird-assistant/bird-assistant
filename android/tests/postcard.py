"""Test separate local and export compositions, privacy toggles, motion and long labels."""
import os
from playwright.sync_api import sync_playwright
from field_ui import FieldUI


def check(browser,w,h,dark):
    ui=FieldUI(browser,'card',w,h,dark,'no-preference' if w==393 else 'reduce')
    ev,tap,shot,p=ui.ev,ui.tap,ui.shot,ui.page
    ev("""()=>{
        const one={...fresh(),name:'普通翠鸟',latin:'Alcedo atthis',date:'2026-11-22',quantity:3,place:'荷塘边',
           observedTime:'07:21',id:'one',theme:2,note:'桥下掠过一道蓝光。停了片刻，它又钻进了芦苇丛。'};
        const days=['01-04','01-08','02-04','05-20','05-26','06-10','08-25','08-26','08-27','10-30','11-22','11-22'];
        patch({records:[one,...days.map((day,i)=>({...one,date:'2026-'+day,id:'r'+i}))]});
        window.drawn=[];window.sends=[];
        const paint=CanvasRenderingContext2D.prototype.fillText,photo=CanvasRenderingContext2D.prototype.drawImage;
        CanvasRenderingContext2D.prototype.fillText=function(t,...args){
           if(this.canvas.width===1080)drawn.push(t);return paint.call(this,t,...args);
        };
        CanvasRenderingContext2D.prototype.drawImage=function(...args){
           if(this.canvas.width===1080)window.blit=args.slice(1);return photo.apply(this,args);
        };
        Field.send=(image,mode)=>sends.push([image.length,mode]);
        window.old=JSON.stringify(data.records);
        act('open:one');
    }""")
    def ready():
        p.wait_for_selector('#journal[data-ready="yes"]')
    ready()
    shot('dusk')
    assert ev("drawn.join('').includes('蓝光')&&!drawn.join('').includes('荷塘边')")
    tap('postcard:turn')
    p.wait_for_timeout(330)
    assert ev("""()=>{
      const s=Postcard.summary(data.records[0]);
      return s.days===11&&s.today===3&&s.gap===23&&s.months[10]===1&&
         $('.log-stamp').textContent.includes('23 天')&&(!Motion.less()||!$('.log-paper').flip)
    }""")
    shot('back')
    tap('postcard:prior')
    ready()
    assert ev("byId(current).date==='2026-10-30'&&$('.log-back').hidden")
    ev('back()')
    p.wait_for_selector('#journal[data-ready="yes"]',state='attached')
    assert ev("current==='one'&&!$('.log-back').hidden&&!$('.log-before').hidden")
    tap('postcard:turn')
    assert ev("$('.log-back').hidden&&JSON.stringify(data.records)===old")
    ev('drawn=[]')
    tap('export')
    ready()
    assert ev("!$('.log-turn')&&!/蓝光|荷塘边|2026/.test(drawn.join(''))")
    for control,text in (('Date','2026'),('Note','蓝光'),('Place','荷塘边')):
        p.check('#include'+control)
        ready()
        assert text in ev("drawn.join('')")
    tap('saveImage')
    assert ev('sends.length===1&&sends[0][0]>10000&&!sends[0][1]')
    ev("""()=>{back();data.records[0].photo='guide-219d942f.jpg';act('export')}""")
    ready()
    assert ev("blit.length===4&&Math.abs(blit[2]/blit[3]-.75)<.0001&&blit[3]<=768")
    ev("window.blit=null;drawn=[]")
    p.uncheck('#includePhoto')
    ready()
    assert ev("!blit&&!/蓝光|荷塘边|2026/.test(drawn.join(''))")
    shot('private')
    ev("""()=>{back();data.records[0].photo='';data.records[0].name='待辨认';
         data.records[0].note='x'.repeat(500);data.records[0].theme=1;render()}""")
    ready()
    tap('postcard:turn')
    assert ev("!$('.log-seasons')&&$('.log-stamp').textContent.includes('同日')")
    shot('unidentified')
    ui.close()
    print(w,'repeat dates, motion, portrait photo, separate export and privacy switches passed',flush=True)


with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox'])
    for size in [(393,852,False),(320,568,True),(812,375,False)]:
        check(b,*size)
    b.close()
