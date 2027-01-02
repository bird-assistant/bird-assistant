"""Run npm test in miniprogram, then build.py, before this offline cross-client check."""
import json
import os
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory

from playwright.sync_api import sync_playwright
from fixtures import assets, handler, mock

project=assets.parents[1]
mini=project.parent/'miniprogram'
if not (mini/'package.json').is_file():
    mini=project.parent
out=assets.parent/'migration'
out.mkdir(exist_ok=True)


def run(browser,width,height,dark,archive):
    p=browser.new_page(viewport={'width':width,'height':height},is_mobile=True,has_touch=True,locale='zh-CN')
    errors=[]
    p.on('pageerror', lambda e: errors.append(str(e)))
    p.set_default_timeout(4800)
    p.add_init_script(mock)
    p.route('**/*',handler)
    p.goto('https://appassets.androidplatform.net/index.html')
    p.wait_for_selector('.hero')
    ev=p.evaluate
    ev("""([backup,dark])=>{
      patch({dark,records:[{id:'old',name:'原有观察',date:'2025-12-28'}]});
      window.adopted=null;window.discards=0;window.remote=[];
      Field.archivePick=()=>setTimeout(()=>receive('archiveReady','local'),15);
      Field.archiveRead=(id,paths)=>JSON.stringify(paths?backup.names:backup.manifest);
      Field.archiveCancel=()=>discards++;
      Field.archiveCommit=(id,snapshot)=>{window.adopted=snapshot;return true};
      Field.social=(op,s,id)=>{
        remote.push(op);
        const args=JSON.parse(s);
        const result=op==='pair'?{id:'bird_'+'a'.repeat(32),profile:{nickname:'岸边'},sessionSeconds:3600}:
          {version:1,owner:args.owner,items:[{id:'arc_'+'f'.repeat(32),created:'2026-12-29T05:00:00Z',bytes:148112,sha256:'1'.repeat(64)}]};
        setTimeout(()=>receive('account'+id,JSON.stringify({result})),15);
      };
    }""",[archive,dark])
    def tap(key):
        p.locator('[data-act="'+key+'"]:visible').last.tap()
    def shot(label):
        p.wait_for_timeout(340)
        p.screenshot(path=out/f'{width}-{label}.png')
        assert not errors,errors
        assert ev("document.documentElement.scrollWidth<=innerWidth+1&&$('.sheet').scrollWidth<=$('.sheet').clientWidth+1")
    tap('user');tap('move:open');shot('start')
    tap('move:adopt')
    assert ev("$('.sign-in').dataset.mode==='adopt'&&$('.code-help').textContent.includes('绑定码')")
    tap('close');tap('move:open');tap('move:file')
    p.wait_for_selector('.move-select');shot('review')
    assert ev("!adopted&&data.records.length===1&&!remote.length&&document.querySelectorAll('.move-select button').length===4")
    tap('shelf:select,records')
    assert '缺少对应观察' in p.inner_text('.sheet')
    tap('shelf:select,books');tap('shelf:select,places');tap('shelf:select,memos')
    assert not p.locator('[data-act="shelf:adopt"]').count()
    tap('close');assert ev('!adopted&&discards===1')
    def reopen():
        ev("go('user')");tap('move:open');tap('move:file');p.wait_for_selector('.move-select')
    reopen()
    ev("patch({dark:!data.dark})");tap('shelf:adopt')
    assert ev('!adopted&&discards===2')
    reopen();tap('shelf:adopt')
    assert ev("""data.records.length===4&&data.records[0].id==='old'&&data.records.some(r=>r.name==='白鹭')&&
      data.books.length===1&&PaperKit.validJournal(data.books[0])&&
      data.memos.length===1&&data.memos[0].body==='两只白鹭'&&byId(data.memos[0].link).name==='白鹭'&&
      data.places.length===1&&data.places[0].name==='湖边'&&!online&&!remote.length""")
    snapshot=ev('adopted')
    assert ev("""()=>{
        const bird=byId(data.memos[0].link);
        const result=Recognition.saved(bird);
        const copy=BackupFormat.pack(Shelf.snapshot());
        return result.includes('87.6%')&&result.includes('Egretta garzetta')&&!result.includes('fixture-only')&&
          copy.manifest.android.records.filter(r=>r.clip).length===2&&copy.manifest.observations.length===3&&
          copy.manifest.android.records.some(r=>r.wechatResult&&r.wechatResult.candidates[0].score===0.876);
    }""")
    for kind in ('audio','video'):
        ev("""kind=>{
          Field.play=(src,video)=>window.played=[src,video];
          current=records().find(r=>r.clip&&r.clip.type===kind).id;
          go('record');
        }""",kind)
        tap('playArchiveClip')
        assert ev('played[0]===byId(current).clip.src&&played[1]===(byId(current).clip.type==="video")')
    reopen()
    assert not p.locator('[data-act="shelf:adopt"]').count()
    assert '没有新增' in p.inner_text('.sheet')
    tap('close');ev("go('user')");tap('move:open');tap('move:cloud')
    p.fill('#pairCode','ABCD EFGH JKLM');tap('so:pair')
    p.wait_for_selector('[data-act="backup:read,0"]');shot('cloud')
    assert ev("page==='storage'&&!$('.cloud-shelf [data-act^=\"backup:delete\"]')&&!$('.cloud-shelf [data-act=\"backup:confirm\"]')&&remote.includes('backupList')&&!remote.includes('backupUpload')")
    assert not errors,errors
    p.close()
    print(width,'offline handoff, staged merge, stale snapshot, duplicates, read-only cloud passed', flush=True)
    return snapshot


with TemporaryDirectory() as d, sync_playwright() as pw:
    tmp=Path(d)
    backup=tmp/'sample.birdbackup'
    for source,name in [('anullsrc=r=16000:cl=mono','voice.wav'),('color=c=green:s=96x64:r=12','flight.mp4')]:
        subprocess.run(['ffmpeg','-loglevel','error','-f','lavfi','-i',source,'-t','0.25',str(tmp/name)],check=True)
    subprocess.run(['node','--test','--test-name-pattern=migrate real photo','tests/local-backup-0420.test.cjs'],
                   cwd=mini,env={**os.environ,'YUJI_TEST_BACKUP':str(backup),'YUJI_TEST_MEDIA':d},check=True)
    # ShelfImport references ImageDecoder even for fixtures that need no conversion.
    sdk=Path(os.getenv('ANDROID_HOME',str(Path.home()/'Android/Sdk')))
    jar=os.pathsep.join([os.environ['JSON_JAR'],os.getenv('ANDROID_JAR',str(sdk/'platforms/android-35/android.jar'))])
    subprocess.run(['javac','-cp',jar,'-d',d,'src/BookFile.java','src/ShelfImport.java','tests/native/WeChatFileTest.java'],cwd=project,check=True)
    stage=tmp/'cache'
    stage.mkdir()
    with subprocess.Popen(['java','-cp',d+os.pathsep+jar,'cn.yuji.field.WeChatFileTest',str(backup),str(stage),
                           str(mini/'miniprogram/travel/assets/trip-dawn.jpg'),d],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True) as proc:
        doc=json.loads(proc.stdout.readline())
        browser=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-gpu'])
        for target in [(393,852,False),(320,568,True),(812,375,False)]:
            snapshot=run(browser,*target,doc)
        browser.close()
        proc.communicate(snapshot+'\n',timeout=20)
        assert proc.returncode==0
        print('Verified original media bytes, corruption rejection and unreferenced undo media cleanup.')
