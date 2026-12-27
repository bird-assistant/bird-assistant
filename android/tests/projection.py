"""Measure the actual projected screen edges throughout a reversible drag.
The mini-program still determines intent. The Android throw deliberately
keeps the cover centered and the near edge readable through the entire gesture.
"""
import os
from pathlib import Path
from fixtures import assets, handler, mock
from playwright.sync_api import sync_playwright

out = assets.parent / "flight"
out.mkdir(exist_ok=True)
measure = """() => {
    const card=document.querySelector('.front'), style=getComputedStyle(card);
    const m=new DOMMatrix(style.transform);
    const [ox,oy]=style.transformOrigin.split(' ').map(parseFloat);
    const project=(x,y)=>{
        const p=new DOMPoint(x-ox,y-oy).matrixTransform(m);
        return [ox+p.x/p.w,oy+p.y/p.w];
    };
    const w=parseFloat(style.width), h=parseFloat(style.height);
    const edge=y=>{
        const [x1,y1]=project(0,y),[x2,y2]=project(w,y);
        return Math.hypot(x2-x1,y2-y1)/w;
    };
    const left=card.getBoundingClientRect().left,right=card.getBoundingClientRect().right;
    const near=edge(h),far=edge(0);
    const top=project(w/2,0),bottom=project(w/2,h);
    return [far/near,near,m.m12,left,innerWidth-right,
        Math.hypot(bottom[1]-top[1],bottom[0]-top[0])/h];
}"""
with sync_playwright() as engine:
    browser = engine.chromium.launch(
        executable_path=os.environ["CHROME"], args=["--no-sandbox"]
    )
    for width, height in [(393,852),(320,568),(812,375),(673,791)]:
        page = browser.new_page(
            viewport={"width":width, "height":height}, is_mobile=True, has_touch=True
        )
        page.set_default_timeout(14000)
        page.route("**/*", handler)
        page.add_init_script(mock)
        page.goto("https://appassets.androidplatform.net/index.html")
        page.wait_for_selector(".hero")
        page.evaluate("""() => {
            let d=PaperKit.makeJournal([{src:'mandarin-water.jpg',width:1200,height:800,persisted:true}],'西岸');
            for(let i=1;i<4;i++)d=PaperKit.addJournalPage(d,true);
            patch({books:[d]});act('journal');
        }""")
        opacity="Number(getComputedStyle(document.body,'::after').opacity)"
        def spotlight(value):
            for _ in range(80):
                if page.evaluate(opacity)==value:return
                page.wait_for_timeout(45)
            raise AssertionError((width,value,page.evaluate(opacity)))
        def hold():
            page.wait_for_selector(".front[data-ready=yes]")
            r = page.locator(".front").bounding_box()
            x,y = round(r["x"]+r["width"]/2),round(r["y"]+r["height"]/2)
            page.mouse.move(x,y)
            page.mouse.down()
            page.wait_for_selector("#folio.lift")
            spotlight(1)
            return x,y,min(245,max(92,min(height*.235,(r["y"]+.5*r["height"])*.7)))
        def shot(name):
            page.wait_for_timeout(340)
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"),name
            page.screenshot(path=out/(str(width)+"-"+name+".png"))
        for theme in ["light","dark"]:
            page.evaluate("dark=>{patch({dark});render()}",theme=="dark")
            x,y,distance=hold()
            initial=page.evaluate(measure)
            axis=initial[3]-initial[4]
            for dx,dy in [(8,1),(-14,7),(20,-11),(-5,-2),(0,0)]:
                page.mouse.move(x+dx,y+dy)
                assert page.evaluate(measure)==initial,(width,theme,dx,dy)
            points=[]
            for i in [0,1,2,3,4,5,6,7,8,9,10,8,6,4,2,0]:
                page.mouse.move(x+(-1)**i*18,y-round(distance*i/10))
                ratio,near,roll,l,r,depth=page.evaluate(measure)
                assert min(l,r)>=-1,(width,theme,i,l,r)
                assert abs(l-r-axis)<.2,(width,i,l,r,axis)
                if round(distance*i/10)>12:
                    assert 0<ratio<1 and roll<0,(width,i,ratio)
                if len(points)<=10:
                    if points: assert ratio<=points[-1], (points,ratio)
                    points.append(ratio)
                else:
                    assert abs(points[i]-ratio)<.002,(width,i,points[i],ratio)
                if i==10:
                    assert .69<ratio<.72 and .72<near<.76 and depth>.46,(width,ratio,near,depth)
                    shot(theme+"-throw")
            assert points[5]-points[10]>points[0]-points[5]
            assert not page.locator(".catch-review").count()
            stop=round(min(210,max(130,.22*height)))+3
            seen=[]
            for dy in [13,32,60,92,115,stop]:
                page.mouse.move(x+(-1)**dy*17,min(height-1,y+dy))
                _,_,_,l,r,_=page.evaluate(measure)
                assert abs(l-r-axis)<.2,(width,dy,l,r,axis)
                seen.append(int(page.locator('#folio .catcher').get_attribute('data-frame')))
            assert seen==sorted(seen) and seen[0]==0 and seen[-1]==6,seen
            ratio,near,roll,l,r,depth=page.evaluate(measure)
            assert 1<ratio<1.25 and near>.425 and roll==0,(ratio,near,roll)
            shot(theme+"-open")
            page.mouse.up()
            page.wait_for_selector(".catch-review")
            shot(theme+"-review")
            assert page.evaluate(opacity)==1
            sheet=page.locator(".catch-review .sheet").bounding_box()
            assert .35<(sheet["y"]+.5*sheet["height"])/height<.55, (width,sheet)
            assert page.evaluate("""()=>Array.from(document.querySelectorAll(".catch-actions button")).every(b=>{
               const r=b.getBoundingClientRect();return r.height>=44&&r.bottom<=innerHeight&&r.right<=innerWidth;
            })""")
            page.locator('[data-act="close"]').click()
            spotlight(0)
            assert page.evaluate("data.books.length===1 && !document.body.classList.contains('deck-away')")
            print(width,theme,"edge ratios",*[round(v,3) for v in points],flush=True)
        page.close()
    browser.close()
