"""Pair two field.py captures in an offline viewer. Requires ImageMagick with WebP."""
from pathlib import Path
import argparse
import base64
import json
import subprocess
from routes import android, inventory

names = {
 'media':'我的素材','flock':'鸟友通讯录',
 'encounter':'相遇对照','encounterRepair':'相遇目录修复',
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
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; media-src data:">
<title>Yuji • Route review and keyboard test</title>
<style>
*{box-sizing:border-box}body{margin:auto;max-width:1540px;color:#183a31;background:#f5f4eb;font:15px/1.55 Roboto,Arial,"Noto Sans CJK SC",sans-serif;padding:18px 4vw}
header,.tools,.pair,figure>div{display:flex;align-items:center;justify-content:space-between;gap:10px}header{border-bottom:1px solid #cbd5c9;margin-bottom:18px;padding-bottom:14px}
h1{font:600 26px Georgia,serif;margin:0}small{letter-spacing:1px;font-weight:650;color:#547965}
label,button,select{font:inherit;color:inherit}
button,select{font-family:Roboto,Arial,"Noto Sans CJK SC",sans-serif;line-height:1.35}select,button{background:#fff;border:1px solid #c8d5c9;border-radius:12px;height:44px;min-width:44px;padding:0 12px}
button{cursor:pointer;font-size:19px;background:#105945;color:white}button:hover{background:#246b50}select{max-width:100%}
.tools{justify-content:center;flex-wrap:wrap}.pair{justify-content:center;align-items:start;gap:2.6vw}
figure{max-width:calc(50% - 5px);margin:20px 0 0;min-width:0}figure>div{margin-bottom:8px;font-weight:bold}img{display:block;border-radius:11px;box-shadow:0 3px 16px #12332422;max-width:44vw;width:auto;height:auto;max-height:74vh}
p{color:#45655b;margin:15px auto;max-width:900px}a{color:inherit}body.night{color:#fffaea;background:#11251f}.night select{background:#19382f}.night p,.night small{color:#b2cebf}
@media(max-width:650px){h1{font-size:19px}header small{font-size:10px}header h1{font-size:17px;white-space:nowrap}header{margin-bottom:10px}.tools{gap:6px}select{padding:0 6px}figure>div{font-size:12px;flex-wrap:wrap;gap:3px}.pair{gap:9px}p{font-size:13px}}
#path{margin:0 0 9px;text-align:center}#path select{width:100%;max-width:510px;font-size:14px}
#limits{margin:12px auto 0;max-width:820px;text-align:left;font-size:14px}
#limits strong{display:block;margin-bottom:4px}
#proof{display:block;margin:12px auto;max-height:68vh;max-width:94%;height:auto}
#limits[hidden],#proof[hidden]{display:none}
#switch{font-size:14px;background:transparent;color:inherit;border-color:#95b3a7}
#switch[aria-pressed=true]{background:#105945;color:white}
#wipe:not([hidden]){display:flex;flex-direction:column;align-items:center}
#split{width:max-content;position:relative;margin:12px auto 0;max-width:100%;overflow:hidden;border-radius:12px;box-shadow:0 4px 24px #13342420;touch-action:pan-y;user-select:none;cursor:ew-resize}
#split img{max-width:90vw;max-height:73vh;box-shadow:none;border-radius:0;pointer-events:none}
#split img+img{position:absolute;left:0;top:0;clip-path:inset(0 0 0 var(--pos))}
#split i{position:absolute;left:var(--pos);top:0;bottom:0;width:2px;background:#ffcf61;box-shadow:0 0 0 1px #15382e86;pointer-events:none}
#wipe label{display:flex;align-items:center;gap:12px;font-size:14px;font-weight:bold;width:min(92%,470px)}
#wipe input{flex:1;min-width:55px;height:44px;accent-color:#147057}
.pair[hidden],#wipe[hidden]{display:none}
#focus summary{cursor:pointer;min-height:44px;text-align:center}
#focus summary:focus-visible{outline:2px solid currentColor}
#movie{max-width:820px;margin:0 auto 12px;text-align:center}
#movie summary{line-height:44px;cursor:pointer;font-weight:600;color:inherit}
#movie video{display:block;max-height:65vh;max-width:100%;margin:auto;border-radius:14px}
#movie .clips{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:8px;margin:10px 0}
#movie button{font-size:14px;padding-inline:13px;min-height:44px}
#movie p{font-size:14px}
</style></head><body>
<header><h1>羽迹　/　Android review</h1><small>41 MINI-PROGRAM ENTRIES  /  36 SCREENS  +  5 STATES</small></header>
MOTIONSECTION
KEYBOARDSECTION
<div id="path"><select aria-label="Mini-program route" id="mini"></select>
<div id="limits" hidden><strong id="pathway"></strong><span id="boundary"></span></div></div>
<div class="tools"><button aria-label="Previous" id="prev">‹</button><select id="route" aria-label="Screen"></select><button aria-label="Next" id="next">›</button>
<select aria-label="Viewport" id="size"></select><select aria-label="Appearance" id="theme"><option value="light">Light</option><option value="dark">Dark</option></select>
<button id="switch" aria-controls="wipe" aria-pressed="false">Drag to compare</button></div>
<div id="wipe" hidden>
<div id="split" style="--pos:50%"><img id="was" alt="0.5.10 on the left"><img id="now" alt="0.5.11 on the right"><i></i></div>
<label>0.5.10 <input aria-label="Width of previous screenshot" type="range" value="50" min="0" max="100" id="divider"> 0.5.11</label>
</div>
<div class="pair"><figure><div>0.5.10 <small id="before">BEFORE</small></div><img id="old" alt="Previous build"></figure><figure><div>0.5.11 <small>CURRENT</small></div><img id="new" alt="Current build"></figure></div>
<p id="caption"></p>
<details id="focus" hidden><summary>Interaction sample · fixed size</summary><img id="proof" src="data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==" alt="Related flow"></details><p>First screens captured from both APK interfaces using test accounts and simulated native calls in Chromium. The map uses offline fixtures. Use Drag to compare for a larger view. Move the divider with a finger or the arrow keys. Outside the controls, the arrow keys change screens.</p>
<script>
const movie=document.getElementById('movie');
if(movie){
 const v=movie.querySelector('video');
 movie.addEventListener('toggle',()=>{if(!movie.open)v.pause()});
 movie.querySelectorAll('button').forEach(b=>b.onclick=()=>{
  if(b.hasAttribute('data-frame')||b.hasAttribute('data-step')){
   v.pause();
   const frame=b.hasAttribute('data-frame')?Number(b.dataset.frame):Math.floor(v.currentTime*25+.001)+Number(b.dataset.step);
   // Seek into the middle of the frame, avoiding a rounded timestamp
   // landing on the previous picture. The capture clock runs at 25 fps.
   v.currentTime=Math.max(0,Math.min((frame+.5)/25,(v.duration||8.32)-.02));
  }else if(b.hasAttribute('data-time')){
   v.currentTime=Number(b.dataset.time);v.play().catch(()=>{});
  }else{
   v.playbackRate=v.playbackRate===1 ? .5 : 1;
   b.textContent=v.playbackRate===1?'Half speed':'Normal speed';
  }
 });
}
const routes=MINIROUTES,art=ACTIONSHOTS,historyShots=REFERENCEKEYS;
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
  if(entry[1]){
    $('proof').src='data:image/webp;base64,'+art[entry[1]];
    $('focus').querySelector('summary').textContent=(historyShots.includes(entry[1])?'0.5.10 reference':'0.5.11 interaction')+' · fixed size';
  }
 }
 const k=$('route').value,mode=$('theme').value,id=[$('size').value,mode,k].join('-');
 document.body.classList.toggle('night',mode==='dark');
 $('before').textContent=k==='flock'?'PREVIOUS INBOX':k==='media'?'PREVIOUS PROFILE':'BEFORE';
 $('old').src='data:image/webp;base64,'+data.old[id];
 $('new').src='data:image/webp;base64,'+data.new[id];
 if(!$('wipe').hidden)loadSplit();
 $('caption').textContent=({map:'Locate yourself or jump to a sighting. Drag the handle or swipe between results. The Tencent layer requires consent and a configured server.',
 media:'Filter by photo, video or audio. Reuse a local file without selecting it again. This sample includes only media present in the library.',
 flock:'Connected accounts can find other birders, handle invitations and manage groups. These examples use simulated responses.',
 encounter:'Link up to four photos and one audio sample, then choose targets and review the independent report.',
 encounterRepair:'This tool inspects saved reports, archives the old directory and lets you review repair choices.',
 bird:'Reference photos, AVONET measurements and source credits are available offline when present. An asterisk in comparisons marks inferred data.',
 compare:'Compare up to three species. Scroll down for measurements and habitat. This page is separate from the encounter evidence report.',
 home:'Swipe the bird to change the cover. Tap the date to choose a fixed bird, a daily rotation or a change on your next visit after 15 minutes. The landscape strip opens the map.',
 notes:'Each note accepts up to six local images, audio clips or videos. Swipe left or tap the overflow button to move, share or recover a note. Filter by tag or folder. Share a text-only card or move the text into a private draft. A map point stays on this device.',
 plan:'Choose a destination, look through earlier sightings or search the catalogue. Reusing a past trip resets preparation progress.',
 post:'Full frames use the original aspect ratio. Tap a photo with metadata to flip it. The guest prompt now stays in the article.',
 storage:'Restore a journal from 原稿回收站, or review a ZIP archive before adding missing items. Also find private originals, local backup, observation photo recovery and draft attachment checks here.',
 journal:'Hold a cover and slide up for sharing or down to review deletion. The far edge narrows to 70% of the near edge. The book travels straight into the painted pelican. At most two sheets follow the cover into the mist or toward the pelican. Release opens a choice. Reduced motion uses the bin.',
 studio:'Tap an element to crop a photo or set a playback range. 排版 · AI keeps a live preview above the controls. New ratios apply across the book.',
 chat:'Pull at the top. The swans cross the open water on the right, above the tabs. Post authors can pin a reply. Reduced motion keeps the refresh status visible.',
 seen:'Search by species or latest site, sort by count or date and filter favorites.',
 calendar:'Jump directly to a month with records and select a day to review sightings.',
 composePost:'Under 我的发布, tap the pencil to revise an existing post. The original attachments and photo parameters stay with it. For a new discussion, tap a staged photo to frame it or reorder attachments. Full video and audio files are sent only after confirmation.',
 thread:'Use the palette beside refresh. Set a wallpaper for this conversation or follow the device default. Unsent text and attachments stay in place.',
 user:'Choose a local avatar, personal cover and wallpapers in 装扮. Drag, zoom or keep the full image inside a border.'})[k]||'Check side margins, text wrapping and touch targets. This view includes existing screens retained for regression checks.';
}
function loadSplit(){
 $('was').src=$('old').src;$('now').src=$('new').src;
}
$('switch').onclick=()=>{
 const enabled=$('wipe').hidden;
 $('switch').setAttribute('aria-pressed',String(enabled));
 $('switch').textContent=enabled?'Side by side':'Drag to compare';
 $('wipe').hidden=!enabled;document.querySelector('.pair').hidden=enabled;
 if(enabled)loadSplit();
};
const split=$('split'),divider=$('divider');
divider.oninput=()=>split.style.setProperty('--pos',divider.value+'%');
function slide(e){
 const box=split.getBoundingClientRect();
 divider.value=String(Math.round(100*(e.clientX-box.left)/box.width));divider.oninput();
}
split.onpointerdown=e=>{if(e.isPrimary){split.setPointerCapture(e.pointerId);slide(e)}};
split.onpointermove=e=>{if(split.hasPointerCapture(e.pointerId))slide(e)};
function move(d){const el=$('route');el.selectedIndex=(el.selectedIndex+d+el.length)%el.length;show()}
$('prev').onclick=()=>move(-1);$('next').onclick=()=>move(1);document.querySelectorAll('select').forEach(s=>s.onchange=s.id==='mini'?choose:show);
document.onkeydown=e=>{if(!['INPUT','SELECT'].includes(e.target.tagName)&&['ArrowLeft','ArrowRight'].includes(e.key))move(e.key==='ArrowRight'?1:-1)};show();
</script></body></html>"""

def build(old,new,out,cache,motion=None,reference=None,keyboard=None):
    section=''
    if motion:
        encoded=base64.b64encode(motion.read_bytes()).decode()
        section=f'''<details id="movie"><summary>0.5.11 journal gestures · both themes</summary>
        <video controls playsinline preload="metadata" aria-label="Light theme on the left and dark theme on the right" src="data:video/mp4;base64,{encoded}"></video>
        <div class="clips"><button data-time="0">Share</button><button data-time="3.64">Move to bin</button>
        <button data-time="6.40">Review</button><button data-frame="43">Upward limit</button>
        <button data-frame="152">Catch</button><button data-frame="182">Blink</button>
        <button data-step="-1">Previous frame</button><button data-step="1">Next frame</button>
        <button>Half speed</button></div>
        <p>Light and dark views of the same gestures. Recorded from the packaged UI with a stepped animation clock.
        These captures show the animation poses. They cannot measure device frame rate.</p></details>'''
    keyboard_section=''
    if keyboard:
        photo=base64.b64encode(keyboard.read_bytes()).decode()
        keyboard_section=f"""<details style="max-width:780px;margin:0 auto 16px;text-align:center">
        <summary style="cursor:pointer;line-height:44px;font-weight:600">0.5.12 · Keyboard follow-up</summary>
        <p>Left, 0.5.11. Right, 0.5.12. In both runs a 320 × 568 window shrinks to 320 × 328 and receives the same Chinese text.
        The final line now stays visible. The keyboard is simulated by resizing the viewport.</p>
        <img id="keyboardCase" style="max-width:100%;height:auto;border-radius:8px"
        alt="The bottom of the question was clipped before. The complete field now fits above the keyboard."
        src="data:image/jpeg;base64,{photo}"><p>The route comparison below covers the larger 0.5.10 to 0.5.11 migration.</p></details>"""
    shots={}
    for key,path in [('old',old),('new',new)]:
        folder=cache/key
        folder.mkdir(parents=True,exist_ok=True)
        shots[key]={}
        for name in names:
            for width in sizes:
                for theme in ['light','dark']:
                    label=f'{width}-{theme}-{name}'
                    route={'flock':'inbox','media':'user'}.get(name,name) if key=='old' else name
                    png=path/(f'{width}-{theme}-{route}.png');webp=folder/(label+'.webp')
                    if not webp.exists() or webp.stat().st_mtime < png.stat().st_mtime:
                        subprocess.run(['magick',str(png),'-quality','81','-define','webp:method=2',str(webp)],check=True)
                    assert webp.read_bytes()[8:12]==b'WEBP'
                    shots[key][label]=base64.b64encode(webp.read_bytes()).decode()
    routes=inventory()
    art={}
    history=[]
    for entry,focus,_,_ in routes.values():
        assert entry in names
        if not focus or focus in art:
            continue
        png=android/'.build'/(focus+'.png')
        if not png.is_file() and reference:
            png=reference/(focus+'.png')
            history.append(focus)
        assert png.is_file(), f'Generate the {focus} action capture before building the comparison'
        result=subprocess.check_output(['magick',str(png),'-resize','720x1600>','-quality','84','webp:-'])
        art[focus]=base64.b64encode(result).decode()
    print(len(art)-len(history),'current actions and',len(history),'labelled references',history)
    template=source.replace('KEYBOARDSECTION',keyboard_section).replace('REFERENCEKEYS',json.dumps(history)).replace('MOTIONSECTION',section).replace('MINIROUTES',json.dumps(routes)).replace('ACTIONSHOTS',json.dumps(art))
    out.write_text(template.replace('NAMES',json.dumps(names)).replace('SIZES',json.dumps(sizes)).replace('SHOTS',json.dumps(shots)),encoding='utf8')

if __name__=='__main__':
    args=argparse.ArgumentParser()
    for a in ['previous','current','output','cache']:args.add_argument(a,type=Path)
    args.add_argument('--motion',type=Path)
    args.add_argument('--reference',type=Path,help='Previous build interaction shots, individually labelled when reused')
    args.add_argument('--keyboard',type=Path,help='0.5.11 and 0.5.12 typing comparison JPEG')
    a=args.parse_args()
    build(a.previous,a.current,a.output,a.cache,a.motion,a.reference,a.keyboard)
