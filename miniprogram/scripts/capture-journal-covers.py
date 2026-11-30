"""Run the compiled journal renderer on real Canvas 2D; fictional journals, licensed fixtures only."""
import argparse, asyncio, base64, json, re
from pathlib import Path
from playwright.async_api import async_playwright

async def main():
 p=argparse.ArgumentParser(description=__doc__);p.add_argument('fixture',type=Path);p.add_argument('output',type=Path);p.add_argument('--browser',required=True);a=p.parse_args()
 root=Path(__file__).resolve().parents[1];compiled=root/'.test-build';modules={}
 def collect(name):
  if name in modules:return
  source=(compiled/name).read_text();modules[name]=source
  for dep in re.findall(r'require\([\'"]([^\'"]+)[\'"]\)',source):
   if not dep.startswith('.'):raise ValueError('Unsupported browser dependency: '+dep)
   target=(compiled/name).parent/dep;relative=target.resolve().relative_to(compiled.resolve()).as_posix();collect(relative if relative.endswith('.js') else relative+'.js')
 for name in ['services/journal-render.js','services/journal-cover.js','services/journal-workspace.js']:collect(name)
 fixture=json.loads(a.fixture.read_text());a.output.mkdir(parents=True,exist_ok=True)
 async with async_playwright() as pw:
  browser=await pw.chromium.launch(executable_path=a.browser,args=['--no-sandbox','--allow-file-access-from-files']);page=await browser.new_page()
  await page.goto('file://'+str(root/'miniprogram/app.wxss'))
  await page.evaluate('document.fonts.ready')
  result=await page.evaluate('''async ({modules,documents,root})=>{
   const cache={};function load(name){if(cache[name])return cache[name].exports;const module={exports:{}};cache[name]=module;const local=path=>{const parts=(name.slice(0,name.lastIndexOf('/')+1)+path).split('/'),out=[];for(const part of parts){if(part==='..')out.pop();else if(part!=='.')out.push(part);}const id=out.join('/');return load(id.endsWith('.js')?id:id+'.js');};new Function('require','module','exports',modules[name])(local,module,module.exports);return module.exports;}
   window.wx={getStorageSync:()=>'',setStorageSync(){}};
   const render=load('services/journal-render.js').renderJournal,cover=load('services/journal-cover.js').journalCoverDocument,sizeFor=load('services/journal-workspace.js').journalThumbnailSize,results=[];
   for(const [id,source]of Object.entries(documents)){
    const doc=cover(source),size=sizeFor(doc.width,doc.height,3),canvas=document.createElement('canvas');canvas.width=size.width;canvas.height=size.height;
    canvas.createImage=()=>{const image=new Image(),setter=Object.getOwnPropertyDescriptor(HTMLImageElement.prototype,'src').set;Object.defineProperty(image,'src',{set(value){setter.call(this,value.startsWith('/assets/')?'file://'+root+'/miniprogram'+value:value.startsWith('/')?'file://'+value:value);}});return image;};
    canvas.getContext('2d').scale(size.height/doc.height,size.height/doc.height);await render(canvas,doc);results.push({id,...size,image:canvas.toDataURL('image/png').split(',')[1]});canvas.width=canvas.height=1;
   }return results;
  }''',{'modules':modules,'documents':fixture['documents'],'root':str(root)})
  records=[]
  for r in result:
   data=base64.b64decode(r.pop('image'));(a.output/(r['id']+'.png')).write_bytes(data);records.append({**r,'bytes':len(data)})
  (a.output/'captures.json').write_text(json.dumps({'renderer':'compiled services/journal-render.ts on browser Canvas 2D; native export remains a device check','captures':records},indent=2)+'\n');print(json.dumps(records));await browser.close()
asyncio.run(main())
