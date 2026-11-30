"""Render real licensed font files beside the same journal content; never adds fonts to the app package."""
import argparse
import hashlib
import json
import re
import shutil
import subprocess
import urllib.request
from urllib.parse import urlparse,unquote
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageOps
from fontTools.ttLib import TTFont

parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('cache',type=Path)
parser.add_argument('output',type=Path)
parser.add_argument('--download',action='store_true',help='Download the pinned registered fonts to the external cache and verify their hashes.')
args=parser.parse_args()
root=Path(__file__).resolve().parents[1]
if args.download:
    args.cache.mkdir(parents=True,exist_ok=True)
    registered=json.loads((root/'docs/design/visual-0.4.29/fonts/font-study.json').read_text())['sources']
    cached=[]
    for entry in registered:
        source=dict(entry)
        with urllib.request.urlopen(source['url'],timeout=90) as response:data=response.read()
        assert hashlib.sha256(data).hexdigest()==source['sha256'],source['id']+' hash mismatch'
        file=args.cache/(source['id']+Path(unquote(urlparse(source['url']).path)).suffix);file.write_bytes(data);source['file']=str(file.resolve())
        license_url=source['licenseUrl'].replace('https://github.com/','https://raw.githubusercontent.com/').replace('/blob/','/')
        with urllib.request.urlopen(license_url,timeout=30) as response:(args.cache/(source['id']+'-OFL.txt')).write_bytes(response.read())
        cached.append(source)
    (args.cache/'sources.json').write_text(json.dumps(cached,indent=2)+'\n')
sources=json.loads((args.cache/'sources.json').read_text())
args.output.mkdir(parents=True,exist_ok=True)
fonts={s['id']:Path(s['file']) for s in sources}
ui_path=subprocess.check_output(['fc-match','-f','%{file}','Noto Sans CJK SC'],text=True).strip()
def font(name,size):
    value=ImageFont.truetype(str(fonts[name]),size)
    if name=='cormorant':
        try:value.set_variation_by_axes([500])
        except (OSError,ValueError):pass
    return value
ui=lambda size:ImageFont.truetype(ui_path,size)
corpus={
 'chinese':'冬日清华园 湖边的一天 鸟类观察 树麻雀 白鹡鸰 红嘴蓝鹊 鸳鸯 鵐 鸟鸣 照片 笔记 分享 手帐 颜色 留住这一刻',
 'traditional':'鳥類觀察 鵲 鶴 鴛鴦 鷦鷯',
 'english':'Winter field notes Anas platyrhynchos Café naïve north lake',
 'numbersSymbols':'0123456789 2026-11-30 3:4 1:1 4:3 50mm 1/1250s f/2.8 ISO400 -10.5°C ± × % ℃ ½ “”，。！？—…·（）'
}
coverage={}
for key,path in fonts.items():
    face=TTFont(path);cmap=face.getBestCmap();coverage[key]={k:{'tested':len(set(v.replace(' ',''))),'missing':''.join(sorted({c for c in v if c!=' ' and ord(c) not in cmap}))} for k,v in corpus.items()};face.close()
width,height=1560,1120
board=Image.new('RGB',(width,height),'#eef3ef');d=ImageDraw.Draw(board)
d.text((20,16),'Journal typography — real font specimens',font=ui(25),fill='#2b513b')
d.text((20,56),'Same paper, photos and copy. Candidate typefaces; custom font delivery is not yet enabled in the Mini Program.',font=ui(14),fill='#7b927c')
photo=Image.open(root/'docs/design/journal-0.4.27/fixtures/avibase-E147E79E.jpg').convert('RGB')
cards=[('A / Handwritten field notes','wenkai','wenkai','wenkai'),('B / Brush title + calm notes','mashan','wenkai','cormorant'),('C / Book-like field journal','noto-serif','noto-serif','cormorant'),('D / Bilingual editorial','noto-serif','noto-serif','cormorant')]
def wrap(text,face,maxwidth):
    lines=[];line=''
    for c in re.findall(r"[A-Za-zÀ-ÿ]+(?:[’'-][A-Za-zÀ-ÿ]+)*|\n|.",text):
        if c=='\n':lines.append(line.rstrip());line='';continue
        if line and face.getlength(line+c)>maxwidth:lines.append(line.rstrip());line=c.lstrip()
        else:line+=c
    if line:lines.append(line)
    return lines
for index,(label,heading,body,latin) in enumerate(cards):
    x=20+index*385;y=123;cw=365
    d.text((x,94),label,font=ui(15),fill='#35583e')
    d.rounded_rectangle((x,y,x+cw,y+875),radius=3,fill='#f6f0df')
    ink='#28513a';pad=23;px=x+pad;pw=cw-pad*2
    if index==3:
        d.text((px,y+25),'WINTER',font=font('cormorant',43),fill=ink)
        d.text((px,y+77),'冬日清华园',font=font(heading,32),fill=ink)
        date_y=y+128;photo_y=y+160
    else:
        d.text((px,y+25),'冬日清华园',font=font(heading,43 if index==1 else 39),fill=ink)
        d.text((px,y+86),'Winter field notes',font=font(latin,25),fill='#638060')
        date_y=y+126;photo_y=y+160
    d.text((px,date_y),'2026年11月30日 · 北京',font=font(body,15),fill='#78856b')
    thumb=ImageOps.fit(photo,(pw,225));board.paste(thumb,(px,photo_y));d.rectangle((px-3,photo_y-3,px+pw+3,photo_y+228),outline='#fffdf6',width=4)
    cy=photo_y+248
    text='初冬的清华园，水面很安静。\n先看清颜色与姿态，再慢慢留下这一页。'
    for line in wrap(text,font(body,22),pw):d.text((px,cy),line,font=font(body,22),fill='#53634b');cy+=34
    cy+=19
    for line in wrap('A quiet morning by the lake.\nKeep the question, and the moment.',font(latin,23),pw):d.text((px,cy),line,font=font(latin,23),fill='#6c795e');cy+=29
    cy+=22;d.line((px,cy,px+pw,cy),fill='#d0d8bd',width=1);cy+=16
    for line in ['3:4 · 1:1 · 4:3','50 mm · f/2.8 · 1/1250 s','ISO 400 · −10.5 °C','Café · 0123456789']:
        d.text((px,cy),line,font=font(body if index!=3 else latin,18),fill='#6d7d5e');cy+=29
    d.text((x+5,y+895),'Title: '+heading+'  /  Notes: '+body,font=ui(11),fill='#78916f')
    d.text((x+5,y+917),'SIL Open Font License 1.1 · source hashes recorded',font=ui(10),fill='#92a087')
d.text((20,1078),'Selected direction: B for short titles, A for notes; C remains the quieter reading alternative. Font files stay outside the app package.',font=ui(14),fill='#58754e')
board.save(args.output/'font-board.png')
for s in sources:
    shutil.copyfile(args.cache/(s['id']+'-OFL.txt'),args.output/(s['id']+'-OFL.txt'))
    s.pop('file',None)
report={'scope':'Actual upstream font files rendered with Pillow. This does not establish native WeChat font loading, line metrics or canvas export parity.','sources':sources,'coverage':coverage,'corpus':corpus,'selection':{'heading':'Ma Shan Zheng for short titles only','notes':'LXGW WenKai','alternative':'Noto Serif CJK SC','latin':'Cormorant Garamond where appropriate'},'runtimeIntegration':False}
(args.output/'font-study.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
print(json.dumps({'output':str(args.output/'font-board.png'),'missing':coverage},ensure_ascii=False))
