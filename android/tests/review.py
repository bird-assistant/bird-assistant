"""Pair two field.py captures in an offline viewer. Requires ImageMagick with WebP."""
from pathlib import Path
import argparse
import base64
import json
import subprocess
from routes import android, inventory

names = {
 'map':'鸟讯地图','received':'收到的整本','receivedRead':'只读手帐','sharedRead':'静态分享页','vault':'私人同步','home':'首页','plan':'出行清单','notes':'随手记','post':'讨论详情','composePost':'发帖',
 'chat':'鸟友','inbox':'消息','thread':'会话','quote':'引用回复','actions':'消息操作','saved':'本机收藏',
 'consent':'联网选择','pair':'连接鸟友号','journal':'手帐','studio':'编辑手帐','readBook':'阅读手帐',
 'record':'观察详情','edit':'编辑观察','export':'分享观察','focus':'识别入口','identify':'识别结果',
 'guide':'鸟种目录','bird':'鸟种资料','compare':'鸟种对比','seen':'已见鸟种','stars':'收藏鸟种',
 'calendar':'观察日历','user':'我的','storage':'本机存储','help':'操作指南','privacy':'数据与隐私','credits':'资源许可'
}
sizes={320:568,360:696,412:850,673:791,812:375}
source="""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:">
<title>Yuji • Android 0.5.5</title>
<style>
*{box-sizing:border-box}body{margin:auto;max-width:1540px;color:#183a31;background:#f5f4eb;font:15px/1.55 system-ui,sans-serif;padding:18px 4vw}
header,.tools,.pair,figure>div{display:flex;align-items:center;justify-content:space-between;gap:10px}header{border-bottom:1px solid #cbd5c9;margin-bottom:18px;padding-bottom:14px}
h1{font:600 26px Georgia,serif;margin:0}small{letter-spacing:1px;font-weight:650;color:#547965}
label,button,select{font:inherit;color:inherit}select,button{background:#fff;border:1px solid #c8d5c9;border-radius:12px;height:44px;min-width:44px;padding:0 12px}
button{cursor:pointer;font-size:19px;background:#105945;color:white}button:hover{background:#246b50}select{max-width:100%}
.tools{justify-content:center;flex-wrap:wrap}.pair{justify-content:center;align-items:start;gap:2.6vw}
figure{margin:20px 0 0;min-width:0}figure>div{margin-bottom:8px;font-weight:bold}img{display:block;border-radius:11px;box-shadow:0 3px 16px #12332422;max-width:44vw;width:auto;height:auto;max-height:74vh}
p{color:#45655b;margin:15px auto;max-width:900px}a{color:inherit}body.night{color:#fffaea;background:#11251f}.night select{background:#19382f}.night p,.night small{color:#b2cebf}
@media(max-width:650px){h1{font-size:19px}header small{font-size:10px}header{margin-bottom:10px}.tools{gap:6px}select{padding:0 6px}figure>div{font-size:12px}.pair{gap:9px}p{font-size:13px}}
#path{margin:0 0 9px;text-align:center}#path select{width:100%;max-width:510px;font-size:14px}
#limits{margin:12px auto 0;max-width:820px;text-align:left;font-size:14px}
#limits strong{display:block;margin-bottom:4px}
#proof{display:block;margin:12px auto;max-height:68vh;max-width:94%;height:auto}
#limits[hidden],#proof[hidden]{display:none}
</style></head><body>
<header><h1>羽迹　/　Android review</h1><small>41 MINI-PROGRAM ENTRIES  /  32 SCREENS  +  5 STATES</small></header>
<div id="path"><select aria-label="Mini-program route" id="mini"></select>
<div id="limits" hidden><strong id="pathway"></strong><span id="boundary"></span></div></div>
<div class="tools"><button aria-label="Previous" id="prev">‹</button><select id="route" aria-label="Screen"></select><button aria-label="Next" id="next">›</button>
<select aria-label="Viewport" id="size"></select><select aria-label="Appearance" id="theme"><option value="light">Light</option><option value="dark">Dark</option></select></div>
<div class="pair"><figure><div>0.5.4 <small id="before">BEFORE</small></div><img id="old" alt="Previous build"></figure><figure><div>0.5.5 <small>CURRENT</small></div><img id="new" alt="Current build"></figure></div>
<p id="caption"></p>
<details id="focus" hidden><summary>Related Android interaction · sample capture at a fixed size</summary><img id="proof" src="data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==" alt="Related flow"></details><p>First screens captured from both APK interfaces using test accounts and simulated native calls in Chromium. The map uses offline fixtures. Open a capture in a separate tab for its full resolution. Use the arrow keys to step through screens.</p>
<script>
const routes=MINIROUTES,art=ACTIONSHOTS;
const $=id=>document.getElementById(id),names=NAMES,sizes=SIZES,data=SHOTS;
Object.keys(names).forEach((k,i)=>$('route').add(new Option(String(i+1).padStart(2,'0')+'　'+names[k],k)));
Object.keys(sizes).forEach(w=>$('size').add(new Option(w+' × '+sizes[w],w)));$('size').value='360';
$('mini').add(new Option('Choose a mini-program entry · 41 routes',''));
Object.keys(routes).forEach((key,i)=>$('mini').add(new Option(String(i+1).padStart(2,'0')+'　'+key,key)));
function choose(){
 const r=routes[$('mini').value];
 if(r)$('route').value=r[0];
 $('focus').open=false;
 show();
}
function show(){
 const r=routes[$('mini').value];
 if(r&&r[0]!==$('route').value)$('mini').value='';
 const entry=routes[$('mini').value];
 $('limits').hidden=!entry;$('focus').hidden=!entry||!entry[1];
 if(entry){
  $('pathway').textContent=entry[2];
  $('boundary').textContent=entry[3];
  if(entry[1])$('proof').src='data:image/webp;base64,'+art[entry[1]];
 }
 const k=$('route').value,mode=$('theme').value,id=[$('size').value,mode,k].join('-');
 $('before').textContent='BEFORE';
 document.body.classList.toggle('night',mode==='dark');
 for(const v of ['old','new'])$(v).src='data:image/webp;base64,'+data[v][id];
 $('caption').textContent=({map:'The location and sighting controls are separate. The drawer has a single handle. The Tencent layer requires a connected account and consent.',
 home:'The landscape strip opens the sightings map. The five main tabs remain in place.',
 notes:'An independent notebook now sits alongside observation notes. Floating access starts off.',
 plan:'The trip accepts a point from the map and suggests nearby observations or saved species.',
 post:'Full frames use the original aspect ratio. Tap a photo with metadata to flip it. The guest prompt now stays in the article.',
 storage:'Open private originals, local backup, observation photo recovery and draft attachment checks here.',
 journal:'Hold a cover and slide up for sharing or down to review deletion. Two leaves at most trail the moving cover.',
 studio:'Open 排版 · AI. The preview remains visible while you change the options. Applying a new aspect ratio changes the whole book.',
 chat:'Pull at the top. The swan family swims in the landscape above the tabs. Reduced motion keeps the refresh status visible.',
 thread:'Use the palette beside refresh. A wallpaper change applies to all chats on this device and preserves drafts.',
 user:'Open 装扮 for a local avatar and cover, observed species or observation counts, colors, density and chat backgrounds.'})[k]||'Check side margins, text wrapping and touch targets. This view includes existing screens retained for regression checks.';
}
function move(d){const el=$('route');el.selectedIndex=(el.selectedIndex+d+el.length)%el.length;show()}
$('prev').onclick=()=>move(-1);$('next').onclick=()=>move(1);document.querySelectorAll('select').forEach(s=>s.onchange=s.id==='mini'?choose:show);
document.onkeydown=e=>{if(e.target.tagName!=='SELECT'&&['ArrowLeft','ArrowRight'].includes(e.key))move(e.key==='ArrowRight'?1:-1)};show();
</script></body></html>"""

def build(old,new,out,cache):
    shots={}
    for key,path in [('old',old),('new',new)]:
        folder=cache/key
        folder.mkdir(parents=True,exist_ok=True)
        shots[key]={}
        for name in names:
            for width in sizes:
                for theme in ['light','dark']:
                    label=f'{width}-{theme}-{name}'
                    route=name
                    png=path/(f'{width}-{theme}-{route}.png');webp=folder/(label+'.webp')
                    if not webp.exists() or webp.stat().st_mtime < png.stat().st_mtime:
                        subprocess.run(['magick',str(png),'-quality','81','-define','webp:method=2',str(webp)],check=True)
                    assert webp.read_bytes()[8:12]==b'WEBP'
                    shots[key][label]=base64.b64encode(webp.read_bytes()).decode()
    routes=inventory()
    art={}
    for entry,focus,_,_ in routes.values():
        assert entry in names
        if not focus or focus in art:
            continue
        png=android/'.build'/(focus+'.png')
        assert png.is_file(), f'Generate the {focus} action capture before building the comparison'
        result=subprocess.check_output(['magick',str(png),'-resize','720x1600>','-quality','84','webp:-'])
        art[focus]=base64.b64encode(result).decode()
    template=source.replace('MINIROUTES',json.dumps(routes)).replace('ACTIONSHOTS',json.dumps(art))
    out.write_text(template.replace('NAMES',json.dumps(names)).replace('SIZES',json.dumps(sizes)).replace('SHOTS',json.dumps(shots)),encoding='utf8')

if __name__=='__main__':
    args=argparse.ArgumentParser()
    for a in ['previous','current','output','cache']:args.add_argument(a,type=Path)
    a=args.parse_args()
    build(a.previous,a.current,a.output,a.cache)
