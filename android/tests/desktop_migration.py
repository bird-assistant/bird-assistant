"""Exercise the mini program, desktop receiver, native importer and built WebView in order."""
from pathlib import Path
from tempfile import TemporaryDirectory
import hashlib, json, os, subprocess
from playwright.sync_api import sync_playwright
from fixtures import assets, handler, mock

project = assets.parents[1]
mini = project.parent/'miniprogram'
if not (mini/'package.json').is_file():
    mini = project.parent
# ShelfImport references ImageDecoder even for fixtures that need no conversion.
sdk=Path(os.getenv('ANDROID_HOME',str(Path.home()/'Android/Sdk')))
jar=os.pathsep.join([os.environ['JSON_JAR'],os.getenv('ANDROID_JAR',str(sdk/'platforms/android-35/android.jar'))])
with TemporaryDirectory() as tmp, sync_playwright() as pw:
    root = Path(tmp)
    subprocess.run(['node','--test','--test-name-pattern=twelve same','tests/local-backup-0420.test.cjs'],
                   cwd=mini,env={**os.environ,'YUJI_DESK_TEST':tmp},check=True)
    report = json.loads((root/'verified.json').read_text())
    assert report['journals']==12 and len(report['files'])==2
    subprocess.run(['javac','-cp',jar,'-d',tmp,'src/BookFile.java','src/ShelfImport.java','tests/native/DesktopFileTest.java'],cwd=project,check=True)
    stage = root/'stage'
    stage.mkdir()
    files = [str(root/f['file']) for f in report['files']]
    browser = pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-gpu'])
    page = browser.new_page(viewport={'width':393,'height':852},is_mobile=True,has_touch=True,locale='zh-CN')
    page.set_default_timeout(5500)
    page.add_init_script(mock)
    page.route('**/*',handler)
    page.goto('https://appassets.androidplatform.net/index.html')
    page.wait_for_selector('.hero')
    ev = page.evaluate
    def tap(key):
        page.locator('[data-act="'+key+'"]:visible').last.tap()
    with subprocess.Popen(['java','-cp',tmp+os.pathsep+jar,'cn.yuji.field.DesktopFileTest',str(stage),*files],
                          stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True) as proc:
        for i in range(2):
            batch = json.loads(proc.stdout.readline())
            ev("""batch=>{
                Field.archivePick=()=>setTimeout(()=>receive('archiveReady','local'),15);
                Field.archiveRead=(id,paths)=>JSON.stringify(paths?batch.names:batch.manifest);
                Field.archiveCancel=()=>{};
                Field.archiveCommit=(id,snapshot)=>{window.adopted=snapshot;return true};
                go('user');
            }""",batch)
            tap('move:open');tap('move:file')
            page.wait_for_selector('.move-select')
            assert page.locator('.move-books>div').count()==6
            page.locator('.move-books summary').tap()
            page.wait_for_timeout(300)
            page.screenshot(path=assets.parent/f'batch-{i}.png')
            tap('shelf:adopt')
            assert ev('data.books.length')==6*(i+1)
            assert ev('data.books.every(b=>PaperKit.validJournal(b))')
            assert ev('new Set(data.books.map(b=>b.id)).size')==6*(i+1)
            proc.stdin.write(ev('adopted')+'\n')
            proc.stdin.flush()
        proc.communicate(timeout=20)
        assert proc.returncode==0
    browser.close()
    digest = lambda raw: hashlib.sha256(raw).digest()
    assert sorted(digest(f.read_bytes()) for f in (stage/'saved').iterdir())==sorted(digest(bytes([i])*7340032) for i in range(12))
    print('Desktop → Android: 12 unique editable journals from 2 files. All 84 MiB of synthetic media matched.')
