"""Compare two complete field.py runs and the grove.py opt-in flows. Excludes personal media."""
import argparse
import base64
import concurrent.futures
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
from review import names, sizes
from routes import inventory

features={'crop':'Preview the exact crop before sending','review':'Check a suggested field note',
          'cover':'Choose a lead photograph','inside':'Inspect a full page','suggest':'Review picture captions',
          'apply':'Review the composed book','saved':'Continue in the editor'}
template="""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>羽迹 · Android 0.5.29</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f4f5ec;color:#113e35;font:15px/1.55 system-ui,sans-serif}
main{max-width:1020px;margin:auto;padding:24px}header{background:radial-gradient(ellipse at 88% 3%,#386d57,#143d35 75%);color:#fff;padding:24px;border-radius:24px}
h1{margin:0;font:600 29px/1.4 Georgia,serif}header p{max-width:660px;margin:7px 0 0;color:#d2e8da}
b{font-weight:600}small{font-size:12px;letter-spacing:.12em;text-transform:uppercase}nav{display:flex;gap:7px;flex-wrap:wrap;margin:18px 0}select,button{padding:10px 14px;min-height:46px;font:inherit;color:inherit;border:1px solid #d9e3d9;border-radius:13px;background:white;max-width:100%;cursor:pointer}
button[aria-pressed=true]{background:#165642;color:white}select:nth-child(2){flex:1}section{display:flex;gap:18px;justify-content:center}figure{min-width:0;margin:0;text-align:center;flex:1}img{max-height:76vh;max-width:100%;border-radius:10px;box-shadow:0 12px 26px #203f3222;background:#e4eee4}figcaption{margin-bottom:10px;font-weight:600}
details{margin:20px 0;background:#fff;padding:18px;border-radius:16px}summary{cursor:pointer}details p{padding:10px 0;border-bottom:1px solid #eee;overflow-wrap:anywhere}#context{color:#54695e;margin:8px 0 14px}#context b{color:#153e35}
@media(max-width:590px){main{padding:12px}header{padding:19px}nav{gap:4px}select,button{padding:7px 10px;font-size:14px}section{gap:7px}h1{font-size:23px}img{border-radius:6px}#route{min-width:70%}}
</style></head><body><main><header><small>羽迹　/　Android　0.5.29</small><h1>Field journal &amp; identification</h1>
<p>Explore the new flows or compare the same screen across releases. These captures use packaged interfaces, sample pictures and simulated accounts, services and map tiles.</p></header>
<nav><button id="story">New flows</button><button id="pair">Compare 41 states</button></nav>
<nav><button id="prev" aria-label="Previous">←</button><select id="route" aria-label="Screen"></select><button id="next" aria-label="Next">→</button><select id="size" aria-label="Window size"></select><button id="dark">Dark</button></nav>
<div id="context" role="status"></div><section id="pictures"></section>
<details><summary>42 mini program entries and their Android destinations</summary><div id="links"></div></details>
</main><script>
const [labels,sizes,features,inventory,shots,lookup]=DATA,el=id=>document.getElementById(id);
let compare=false,dark=false;
function options(id,kv){el(id).replaceChildren(...Object.entries(kv).map(([k,n])=>new Option(n,k)))}
function render(){
 const size=el('size').value,key=el('route').value;
 const tag=compare?size+'-'+(dark?'dark':'light')+'-'+key:size+'-'+key;
 const info=compare?'36 screens and 5 interaction states across five window sizes and both themes.':'These examples use simulated replies. No photos were sent to a live model.';
 el('context').textContent=(el('route').selectedIndex+1)+' / '+el('route').length+'　'+info;
 el('pictures').replaceChildren(...(compare?['previous','current']:['new']).map(group=>{
  const fig=document.createElement('figure'),img=document.createElement('img'),label=document.createElement('figcaption');
  label.textContent=group==='previous'?'0.5.28':'0.5.29';img.alt=el('route').selectedOptions[0].text+' '+label.textContent;
  img.src='data:image/webp;base64,'+shots[lookup[group+'/'+tag]];
  fig.append(label,img);return fig;
 }));
 el('dark').hidden=!compare;el('dark').setAttribute('aria-pressed',dark);
}
function mode(on){
 compare=on;options('route',on?labels:features);
 options('size',on?Object.fromEntries(Object.entries(sizes).map(([w,h])=>[w,w+' × '+h])):{393:'393 × 852',320:'320 × 568 · dark',812:'812 × 375'});
 el('size').value=on?'412':'393';el('route').value=on?'user':'cover';
 el('story').setAttribute('aria-pressed',!on);el('pair').setAttribute('aria-pressed',on);render();
}
for(const [name,[key,,action,scope]] of Object.entries(inventory)){
 const p=document.createElement('p'),button=document.createElement('button');
 button.textContent=labels[key];button.onclick=()=>{mode(true);el('route').value=key;render();el('route').scrollIntoView()};
 p.append(button,document.createTextNode('　'+name+'　'+action+'　'+scope));el('links').append(p);
}
el('story').onclick=()=>mode(false);el('pair').onclick=()=>mode(true);el('size').onchange=el('route').onchange=render;
el('dark').onclick=()=>{dark=!dark;render()};
for(const [key,delta] of [['prev',-1],['next',1]])el(key).onclick=()=>{const r=el('route');r.selectedIndex=(r.selectedIndex+delta+r.length)%r.length;render()};
mode(false);
</script></body></html>"""

def build(a):
    images={}
    lookup={}
    for group,path in [('previous',a.previous),('current',a.current),('new',a.new)]:
        keys=([f'{w}-{t}-{k}' for w in sizes for t in ['light','dark'] for k in names] if group!='new'
              else [f'{w}-{k}' for w in [393,320,812] for k in features])
        for tag in keys:
            file=path/(tag+'.png')
            digest=hashlib.sha256(file.read_bytes()).hexdigest()
            lookup[group+'/'+tag]=digest
            images[digest]=file
    a.cache.mkdir(exist_ok=True,parents=True)
    def encode(item):
        k,src=item
        webp=a.cache/(k+'.webp')
        if not webp.exists():
            subprocess.run([shutil.which('magick') or 'convert',str(src),'-quality','84','-define','webp:method=2',str(webp)],check=True)
        buf=webp.read_bytes()
        assert buf[8:12]==b'WEBP'
        return k,base64.b64encode(buf).decode()
    with concurrent.futures.ThreadPoolExecutor(2) as pool:
        result=dict(pool.map(encode,images.items()))
    data=json.dumps([names,sizes,features,inventory(),result,lookup],ensure_ascii=False).replace('<',r'\u003c')
    a.output.write_text(template.replace('=DATA,','='+data+','),encoding='utf-8')
    print(len(lookup),'captures',len(result),'unique',a.output.stat().st_size,'bytes')
if __name__=='__main__':
    parser=argparse.ArgumentParser()
    for key in ('previous','current','new','cache','output'):
        parser.add_argument(key,type=Path)
    build(parser.parse_args())
