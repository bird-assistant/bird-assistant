"""Verify that the tested interface, actual offline model and brand are in the APK."""
from PIL import Image
from io import BytesIO
from pathlib import Path
from zipfile import ZipFile
import hashlib, json, subprocess, os, re
base=Path(__file__).resolve().parents[1]
apk=base/'.build/Yuji-0.5.44.apk'
bt=Path(os.environ.get('BUILD_TOOLS',str(Path(os.environ['ANDROID_HOME'])/'build-tools/35.0.0')))
from tempfile import TemporaryDirectory
with ZipFile(apk) as z, TemporaryDirectory() as staging:
    subprocess.run(['node',str(base/'renderer/prepare.cjs'),str(base/'web'),staging],check=True)
    def expected(file):
        compiled=Path(staging)/file.name
        return (compiled if compiled.is_file() else file).read_bytes()
    assert z.testzip() is None
    # Verify each bundled byte against its source and expand the HTML back to
    # the original order. Catch omitted files, duplicate tags and stale builds.
    source=base/'web'
    original=(source/'index.html').read_text(encoding='utf-8')
    packed=z.read('assets/index.html').decode('utf-8').replace('\r\n','\n')
    for ext,tag,separator in [('css','<link rel="stylesheet" href="{}">',b'\n'),
                              ('js','<script src="{}"></script>',b'\n;\n')]:
        pattern=re.escape(tag).replace(re.escape('{}'),r'([a-z0-9-]+\.'+ext+')')
        entries=re.findall(pattern,original)
        delivered=re.findall(pattern,packed)
        assert 0<len(delivered)<=12
        i=0
        for name in delivered:
            raw=z.read('assets/'+name)
            if name.startswith('group-'):
                group=[]
                while raw:
                    f=source/entries[i]
                    payload=expected(f)
                    assert raw.startswith(payload) and payload,f
                    if ext=='js':assert payload.startswith(b"'use strict';")
                    assert 'assets/'+f.name not in z.namelist()
                    raw=raw[len(payload):]
                    if raw:
                        assert raw.startswith(separator)
                        raw=raw[len(separator):]
                    i+=1
                    group.append(f.name)
                packed=packed.replace(tag.format(name),'\n'.join(map(tag.format,group)))
            else:
                assert entries[i]==name
                if (source/name).is_file():assert raw==expected(source/name)
                i+=1
        assert i==len(entries)
    assert packed==original
    for f in source.iterdir():
        if f.suffix not in ('.css','.js','.html'):assert z.read('assets/'+f.name)==f.read_bytes()
        elif f.suffix in ('.css','.js'):assert '"'+f.name+'"' in original
    for unsafe in ['.jks','.keystore','.env','.py','.ts','.wxml']:
        assert not any(f.endswith(unsafe) for f in z.namelist())
    assert hashlib.sha256(z.read('assets/bird.tflite')).hexdigest()=='350fcd8cf1df1560060d464595dfed8b174b05792788052896004848d9ad04f9'
    assert hashlib.sha256(z.read('assets/detector.tflite')).hexdigest()=='020d9f0a3e8b84e13cb1dbe70a756ef4dd5884bfc50e77f43c7bac84e791dd9d'
    for fn in (b'paperSharePose', b'paperDeletePose', b'journalDeckPose'):
        assert fn in z.read('assets/paper.js')
    for asset in ['cloud-scroll-left','cloud-scroll-right','sharing-whisper','swan-black','swan-ivory','swan-cygnet']:
        assert Image.open(BytesIO(z.read('assets/'+asset+'.png'))).width > 80
    atlas=Image.open(BytesIO(z.read('assets/pelican.png')))
    assert atlas.size==(4*352,3*348)
    alpha=atlas.convert("RGBA").getchannel("A")
    for y in range(0,atlas.height,348):
        for x in range(0,atlas.width,352):
            assert alpha.crop((x,y,x+352,y+348)).getextrema()==(0,255)
    assert b'renderJournal' in z.read('assets/paper.js')
    assert len([n for n in z.namelist() if n.startswith('assets/art-') and n.endswith('.jpg')])==30
    assert len([n for n in z.namelist() if n.startswith('assets/art-') and n.endswith('.png')])==33
    assert len([n for n in z.namelist() if n.startswith('assets/font-') and n.endswith('.ttf')])==48
    assert b'YujiBrush' in z.read('assets/font-notices.txt')
    labels=json.loads(z.read('assets/birds.json'))
    assert labels[166][:2]==['鸳鸯','Aix galericulata']
    assert labels[567][:2]==['苍鹭','Ardea cinerea']
    assert len(labels)>=964
    illustrated=[b[4]['image'] for b in labels if b[4].get('image')]
    assert len(illustrated)>60 and sum('wing' in b[4] for b in labels)>1500
    for entry in illustrated:
        assert entry['license'] in ('CC BY 4.0','CC0 1.0') and entry['credit'] and entry['sourceUrl'] and entry['licenseUrl']
        Image.open(BytesIO(z.read('assets/'+entry['src']))).verify()
    for abi in ['armeabi-v7a','arm64-v8a','x86','x86_64']:
        assert z.read('lib/'+abi+'/libtensorflowlite_jni.so').startswith(b'\x7fELF')
    assert z.read('classes.dex').startswith(b'dex\n')
    assert Image.open(BytesIO(z.read('assets/yuji.png'))).convert('RGBA').tobytes()==Image.open(BytesIO(z.read('res/drawable-nodpi-v4/yuji.png'))).convert('RGBA').tobytes()
info=subprocess.check_output([str(bt/('aapt.exe' if os.name=='nt' else 'aapt')),'dump','badging',str(apk)]).decode()
app="cn.yuji.field.studio"+{"1":".preview","lab":".lab","field":".field","move":".move","rescue":".rescue","grove":".grove","creek":".creek","dawn":".dawn","mist":".mist"}.get(os.getenv("YUJI_PREVIEW"),"")
assert f"package: name='{app}' versionCode='53' versionName='0.5.44'" in info
assert "launchable-activity: name='cn.yuji.field.Main'" in info
assert {l.split("'")[1] for l in info.splitlines() if l.startswith("uses-permission:")}=={"android.permission.ACCESS_COARSE_LOCATION","android.permission.ACCESS_FINE_LOCATION","android.permission.INTERNET","android.permission.CAMERA","android.permission.RECORD_AUDIO","android.permission.POST_NOTIFICATIONS","android.permission.ACCESS_NETWORK_STATE"}
print('Passed packaged files, model label mapping, platform and permission checks')

# Validate the actual compiled manifest. The capture screen and temporary URI
# provider must remain private and coexist with the older pilot on the same phone.
import re
tree=subprocess.check_output([str(bt/('aapt.exe' if os.name=='nt' else 'aapt')),
                              'dump','xmltree',str(apk),'AndroidManifest.xml']).decode()
components=re.split(r'(?m)^\s*E: (?:activity|provider|service) \(line=',tree)[1:]
def component(name):
    matches=[block for block in components if '"cn.yuji.field.'+name+'"' in block]
    assert len(matches)==1
    return matches[0]
assert '"android.permission.BIND_JOB_SERVICE"' in component('MessageCheck')
for name in ('Viewfinder','Transfers'):
    assert re.search(r'android:exported\([^\n]*\)0x0\s',component(name)),name
assert f'"{app}.files"' in component('Transfers')
assert re.search(r'android:exported\([^\n]*\)0xffffffff',component('Main'))
from tempfile import TemporaryDirectory
with ZipFile(apk) as z, TemporaryDirectory() as staging:
    subprocess.run(['node',str(base/'renderer/prepare.cjs'),str(base/'web'),staging],check=True)
    def expected(file):
        compiled=Path(staging)/file.name
        return (compiled if compiled.is_file() else file).read_bytes()
    recordings=json.loads(z.read('assets/calls.json'))
    assert len(recordings)>=792 and sum(map(len,recordings.values()))>=1431
    assert all(r['u'].startswith('https://') and r['c'] and r['l'] and r['p'] for rows in recordings.values() for r in rows)
    assert set(recordings).issubset({row[4].get('id') for row in json.loads(z.read('assets/birds.json'))})
    for icon in 'home journal chat user scan mic video image settings chevron minus close'.split():
        assert z.read('assets/mini-'+icon+'.png').startswith(b'\x89PNG')
    for key in 'home journal focus chat user'.split():
        assert 'res/drawable/tab_'+key+'.xml' in z.namelist()
    dex=z.read('classes.dex')
    assert b'onRenderProcessGone' in dex
    for cls in ['CameraUi','CameraTray','CameraSheet','FieldRecorder','LensScale','ZoomRail','ZoomPanel','ZoomReadout','LiveFrame','LiveTrack','CameraButtons','ChatStream','CloudFrame','JournalMovie','MovieBridge','GuideCalls','JournalPdf']:
        assert ('Lcn/yuji/field/'+cls+';').encode() in dex,cls
    assert b'Lcn/yuji/field/Viewfinder;' in dex
    assert b'Lcn/yuji/field/SoundRecorder;' in dex
    assert b'Lcn/yuji/field/PhotoClock;' in dex
    assert b'Lcn/yuji/field/ReadingArchive;' in dex
    assert b'BIRDRL01' in dex
    assert b'Lcn/yuji/field/OnlineRecognition;' in dex
    assert b'Lcn/yuji/field/EncounterStore;' in dex
print('Passed private viewfinder and provider manifest checks')
