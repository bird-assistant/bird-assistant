"""Verify that the tested interface, actual offline model and brand are in the APK."""
from PIL import Image
from io import BytesIO
from pathlib import Path
from zipfile import ZipFile
import hashlib, json, subprocess, os
base=Path(__file__).resolve().parents[1]
apk=base/'.build/Yuji-0.1.0.apk'
bt=Path(os.environ.get('BUILD_TOOLS',str(Path(os.environ['ANDROID_HOME'])/'build-tools/35.0.0')))
with ZipFile(apk) as z:
    assert z.testzip() is None
    for f in (base/'web').iterdir():
        assert z.read('assets/'+f.name)==f.read_bytes(),f
    for unsafe in ['.jks','.keystore','.env','.py','.ts','.wxml']:
        assert not any(f.endswith(unsafe) for f in z.namelist())
    assert hashlib.sha256(z.read('assets/bird.tflite')).hexdigest()=='350fcd8cf1df1560060d464595dfed8b174b05792788052896004848d9ad04f9'
    labels=json.loads(z.read('assets/birds.json'))
    assert labels[166][:2]==['鸳鸯','Aix galericulata']
    assert labels[567][:2]==['苍鹭','Ardea cinerea']
    assert len(labels)>=964
    for abi in ['armeabi-v7a','arm64-v8a','x86','x86_64']:
        assert z.read('lib/'+abi+'/libtensorflowlite_jni.so').startswith(b'\x7fELF')
    assert z.read('classes.dex').startswith(b'dex\n')
    assert Image.open(BytesIO(z.read('assets/yuji.png'))).convert('RGBA').tobytes()==Image.open(BytesIO(z.read('res/drawable-nodpi-v4/yuji.png'))).convert('RGBA').tobytes()
info=subprocess.check_output([str(bt/('aapt.exe' if os.name=='nt' else 'aapt')),'dump','badging',str(apk)]).decode()
assert "package: name='cn.yuji.field' versionCode='1' versionName='0.1.0'" in info
assert "launchable-activity: name='cn.yuji.field.Main'" in info
assert [line for line in info.splitlines() if line.startswith('uses-permission:')]==["uses-permission: name='android.permission.INTERNET'"]
print('Passed packaged files, model label mapping, platform and permission checks')
