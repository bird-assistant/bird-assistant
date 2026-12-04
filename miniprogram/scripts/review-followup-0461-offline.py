"""Offline static projection fallback; does not execute browser/native components or gestures.

Reads the same generated WXML/WXSS HTML as the browser review. Explicit adaptations:
native form values become static text boxes; viewport units/safe inset are resolved;
the generated sprite's brightness/invert filter is baked for the print renderer.
No product layout is redesigned. Browser/native clamping and animation remain unaccepted.
"""
from pathlib import Path
from concurrent.futures import ProcessPoolExecutor
import json, re, os, logging, base64, io
from lxml import html as lhtml
from PIL import Image
import pymupdf
from weasyprint import HTML, CSS

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'docs/design/followup-0.4.61'
SELECTED={'notesList','notesEdit','notesShare','notesOpen','notesLongList','notesSmall','notesKeyboard','notesSwipe','notesTrashList','identifyLive','identifyReview','identifyFragments','birdLibrary','libraryMotion','libraryRailMotion','threadedPost','threadedPostExpanded','replyAttachment','forum','mapTripSetup','mapTripAdvice','personalSettings','personalCalendarSigned','personalPlaces','growth','accountLogin','accountPrivacy','inboxActivity','friendsRequests','groupSettings','forward','chatTools','journalReader','editorPhotoMetadata','dailyQuiz','comparisonPage','finderFilters'}
logging.getLogger('weasyprint').setLevel(logging.CRITICAL)

def render(job):
 theme,path=job;path=Path(path);name=path.stem;match=re.search(r'-(\d+)x(\d+)$',name);w,h=map(int,match.groups());kind=name.split('-')[0]
 source=path.read_text();source=re.sub(r'(-?[\d.]+)vh',lambda m:str(float(m[1])*h/100)+'px',source);source=re.sub(r'(-?[\d.]+)vw',lambda m:str(float(m[1])*w/100)+'px',source);source=source.replace('env(safe-area-inset-bottom)','0px')
 source=re.sub(r'(?<![-\w])inset:\s*0\s*([;}])',r'top:0;right:0;bottom:0;left:0\1',source)
 tree=lhtml.fromstring(source)
 for n in tree.xpath('//input|//textarea'):
  value=n.get('value') if n.tag=='input' else n.text or n.get('value')
  n.tag='div';n.text=value or n.get('placeholder','');n.set('style',n.get('style','')+';white-space:pre-wrap;overflow:hidden;')
 for n in tree.xpath('//script'):n.getparent().remove(n)
 baked={}
 for n in tree.xpath('//img[contains(concat(" ",normalize-space(@class)," ")," art-atlas ")]'):
  tone=next((parent.get('class','') for parent in n.iterancestors() if 'art-frame' in parent.get('class','').split()),'')
  rgb=255 if 'art-white' in tone or ('art-accent' in tone and theme=='light') else 230 if theme=='dark' and 'art-accent' not in tone else None
  if rgb is None:continue
  src=n.get('src');key=(src,rgb)
  if key not in baked:
   original=Path(src.removeprefix('file://'));im=Image.open(original).convert('RGBA');ink=Image.new('RGBA',im.size,(rgb,rgb,rgb));ink.putalpha(im.getchannel('A'));data=io.BytesIO();ink.save(data,format='PNG');baked[key]='data:image/png;base64,'+base64.b64encode(data.getvalue()).decode()
  n.set('src',baked[key])
 prepared=lhtml.tostring(tree,encoding='unicode');css=CSS(string=f'@page{{size:{w}px {h}px;margin:0}}html,body{{width:{w}px;height:{h}px;margin:0}}body{{font-family:"Noto Sans CJK SC",sans-serif}}input,textarea,button{{font-family:inherit}}')
 document=HTML(string=prepared,base_url=str(path.parent)).render(stylesheets=[css]);page=document.pages[0]
 boxes=[]
 for box in page._page_box.descendants():
  n=box.element
  if n is None or box.__class__.__name__ in ('TextBox','LineBox','InlineBox'):continue
  cls=n.get('class','').split()
  if set(cls)&{'art-frame','note-swipe-row','companion-open','memo-resize','note-body-input','reply-photo-remove','atlas-tab-indicator','atlas-rail-indicator'}:boxes.append({'class':n.get('class'),'x':round(box.position_x,2),'y':round(box.position_y,2),'width':round(box.width,2),'height':round(box.height,2)})
 if w==390 and kind in SELECTED:
  target=0
  if kind=='replyAttachment':
   for index,printed in enumerate(document.pages):
    if any(box.element is not None and 'reply-photo-remove' in box.element.get('class','').split() for box in printed._page_box.descendants()):target=index;break
  pdf=pymupdf.open(stream=document.write_pdf(),filetype='pdf');pix=pdf[target].get_pixmap(matrix=pymupdf.Matrix(1.5,1.5),alpha=False);pix.save(OUT/f'{theme}-{kind}.png')
 return {'theme':theme,'kind':kind,'width':w,'height':h,'printPages':len(document.pages),'boxes':boxes}

if __name__=='__main__':
 import sys
 base=Path(sys.argv[1]);jobs=[(theme,str(path)) for theme in ['light','dark'] for path in sorted((base/theme).glob('*.html'))]
 if len(sys.argv)>2:jobs=[job for job in jobs if Path(job[1]).name.startswith(sys.argv[2]+'-')]
 OUT.mkdir(parents=True,exist_ok=True)
 with ProcessPoolExecutor(max_workers=4) as pool:results=list(pool.map(render,jobs))
 audit={'version':'0.4.61','renderer':'WeasyPrint static source projection','nativeAcceptance':'pending','browserExecution':'not performed; local browser file access restricted','adaptations':['Native input values projected as text','Viewport CSS units and zero safe inset resolved','Generated raster brightness/invert filters precomputed'],'limits':['No browser JavaScript, native components, native line-clamp, gestures, camera or model execution','Print pagination and font metrics can differ from native and browser rendering'],'checked':len(results),'results':results}
 (OUT/('offline-audit.json' if len(sys.argv)==2 else 'offline-'+sys.argv[2]+'-audit.json')).write_text(json.dumps(audit,ensure_ascii=False,indent=2)+'\n');print(json.dumps({'projected':len(results),'renderer':audit['renderer']}))
