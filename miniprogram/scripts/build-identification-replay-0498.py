from pathlib import Path
from PIL import Image,ImageFilter
import json,shutil,subprocess
import argparse
parser=argparse.ArgumentParser(description='Build labelled real-photo replay cases, including a controlled pan MP4.')
parser.add_argument('--out',type=Path,required=True);args=parser.parse_args()
W=Path(__file__).resolve().parents[1];E=args.out.resolve();F=E/'fixtures';F.mkdir(parents=True,exist_ok=True)
for name in ['magpie.jpg','great-tit.jpg','mallard.jpg','provenance.json']:
 shutil.copyfile(W/'tests/fixtures/core-0498'/name,F/name)
C=F/'cases';C.mkdir(exist_ok=True)
provenance=json.loads((F/'provenance.json').read_text());provenance[2].update(license='CC BY 3.0',licenseUrl='https://creativecommons.org/licenses/by/3.0/')
(F/'provenance.json').write_text(json.dumps(provenance,ensure_ascii=False,indent=2)+'\n')
cases=[]
def keep(id,image,source,expected,change):
 path=C/(id+'.png');image.convert('RGB').save(path);cases.append({'id':id,'source':source,'image':id+'.png','expectedBirds':expected,'transformation':change})
for name in ['magpie','great-tit','mallard']:
 with Image.open(F/(name+'.jpg')) as im:
  keep(name,im,name,1,'Original licensed thumbnail, decoded without a content crop')
  keep(name+'-rotated',im.transpose(Image.Transpose.ROTATE_90),name,1,'Pixels rotated 90 degrees, not an EXIF tag')
magpie=Image.open(F/'magpie.jpg').convert('RGB');background=magpie.crop((880,60,1280,810)).resize((1280,900));keep('negative-branches',background,'magpie',0,'Bird-free right-side crop, enlarged to a controlled background')
for size in [120,220]:
 im=background.copy();photo=magpie.copy();photo.thumbnail((size,size));im.paste(photo,(600,320));keep('distant-'+str(size),im,'magpie',1,'Entire real photo inset at '+str(size)+'px; controlled composite, not a natural scene')
im=background.copy();photo=magpie.resize((420,280));im.paste(photo,(80,90));im.paste(photo,(720,500));keep('two-birds',im,'magpie',2,'Two instances of the same licensed real photo; controlled composite')
keep('magpie-blurred',magpie.filter(ImageFilter.GaussianBlur(4)),'magpie',1,'Controlled Gaussian blur radius 4px')
subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-y','-loop','1','-i',str(F/'magpie.jpg'),'-vf',"scale=1440:960,crop=1280:854:x='80+35*sin(t*2)':y=50",'-t','3','-r','24','-c:v','libx264','-pix_fmt','yuv420p',str(F/'controlled-pan.mp4')],check=True)
subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-y','-i',str(F/'controlled-pan.mp4'),'-vf','fps=2','-frames:v','6',str(C/'video-%02d.png')],check=True)
for index,path in enumerate(sorted(C.glob('video-*.png'))):
 cases.append({'id':path.stem,'source':'magpie','image':path.name,'expectedBirds':1,'transformation':'Timestamp '+str(index*.5)+'s extracted from a controlled 3s pan MP4; not a natural bird video'})
(C/'manifest.json').write_text(json.dumps({'version':1,'scope':'Licensed real photos and explicitly controlled transformations. Expected bird presence is a small hand-labelled diagnostic set, not accuracy ground truth for general use.','cases':cases},indent=2)+'\n')
print('Prepared',len(cases),'controlled replay cases. No camera/provider acceptance is implied.')
