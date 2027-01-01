"""Replay a real old APK's web assets then the new ones using the same local mock store.

Usage: python tests/upgrade.py /path/to/Yuji-0.2.0.apk
This checks document compatibility, not Android PackageManager or filesystem migration.
"""
import hashlib
import json
import mimetypes
import os
import sys
from pathlib import Path
from zipfile import ZipFile
from playwright.sync_api import sync_playwright
from fixtures import assets, mock

old=Path(sys.argv[1])
digest=hashlib.sha256(old.read_bytes()).hexdigest()
v50=digest in {
    "59a210294c9ddaa233cfff814898fae46ff5d929508eda9204aac86770c8113d",
    "ccec7a7b1247f53b00c4137fbf70ee7ab22d33ae34af357552bee7be723a2edc",
    'ce0cabde0315de8a026877eb920fc004fe5b4948646bf0b0f6dc0f3b7ee24050',
    '711c520205cd995ddf20ad964c38fec137b3b49b531265f57ab3f8f3b09216f4',
    '2d2e9a12c5e637fb085ed9b8a0d9a72e48c51aadf9bcbdf660962f9677ad877d',
    'c6496cdd2e0be96ac539cdb81c6fa150a4dc40908de8007ca2b9c98987532b58',
    'b8916d651fdd969312fffe94341e64afaac18db87ecb2ea3ff2eecef2832a85b',
    '33fc664a5c7840b83bee09c234acbd9c56f6063aa9a4b0f82fae90565f003ec8',
    'a9880e0bc52aedd2542406ffe2afef92e4e2bc282d59b780d78a043ef73d7946',
    'f3d8f431cd5e5f7260858fbd93151cd69101147567b6e70617731745d2cd6102',
    '7bbce2686cc0f0aee348f1fa6705ec6407f8ebefa35b0bf99cf7e0234c4ffcc5',
    '2a31c02f795a63cd92583211792784267cf122652ee192aa3b4615e05c9417d0',
    'bef64e373497b685b64d1b1c97d26a8ce2e65d89783d6a055f47ae3638931228',
    '95dc48f9757c46de05e575910f10761f3593d0b0d5621f1bac42897674f4bdb3',
    'fcdbbac15903add482a2ca54f0a31fbca4c464baf4f26e393917f2d6d770939a',
    '29937dc93e8ec965c2bf7745f8a1c0a9572215c8358399e706f8d5ba14754c02',
    'd78fd2ccc3ec4ca4579cd41b416ea3eaedb29dca816074045e250adeedd4028f',
    'a0a8e27005984ad8fe7aef8af1b74ec58cc6019b6b1b4b259b75570e6469c7db',
    'b7aa11fb21b143350bfbc256c862a878f8ca06df80abbc2cf326a9a82791aefe',
    '2edc746f5f4c28ac365d9a5c5ab5badf478497646e10ecb4b830f262763b9e27',
    '9bdc3f14758df4ce499c909cd706b9069fbb010cf25cf2a2f291fd6d8ce0dad7',
    '3791b06bf7bfd4d585dee811144128ea37f22a0a9d02875dd33fa9e9c7a9226c',
    '9c9765327e790f61082642bd0a70dd0c1384827a42e86c1a9640c0bf2ae4275b',
    '2e3bfd32b4055b0124c0c1f1597620cd574adfbc40ec19e4783cff8391165132',
}
v44=v50 or digest=="6f524c33eec6263fb26e1f41e8d1dc92850cb7bcb7ac4518ff3284db4c8de9b7"
v43=v44 or digest=="b3e8679d98f1760e420d735e72eefde48791c87e84c728585a485035f4aff293"
v42=v43 or digest=="114f857cb9ee773c722335fedd7668b4fae667a5945765b58e759e89f00e81f8"
v41=v42 or digest=="d67c3b54d63378d99eb19d47e953868083bece316281bcb5e082ac0287e56692"
v4=v41 or digest=='b3a61bc4d63489adb0d2321c867c4e00869393d28990e4cc3ba7fbca02b521bd'
v3=v4 or digest=='05173d77c3f0479b418673dcf2ce7aabc212a875f0aadafd614ecf236a415ea2'
assert v3 or digest=='728d642ff822bf666bae0f600593f1fc244ca289b02285d390b184dfd26cc7c7'
new=assets.parent/'Yuji-0.5.29.apk'
url='https://appassets.androidplatform.net/index.html'
with sync_playwright() as engine,ZipFile(old) as before,ZipFile(new) as after:
    current=before
    def serve(route):
        resource=route.request.url.split('/')[-1]
        if 'assets/'+resource not in current.namelist():
            route.abort()
            return
        route.fulfill(body=current.read('assets/'+resource),content_type=mimetypes.guess_type(resource)[0] or 'text/plain')
    browser=engine.chromium.launch(executable_path=os.environ.get('CHROME','/usr/bin/chromium'),
                                   args=['--no-sandbox','--disable-gpu','--disable-dev-shm-usage'])
    p=browser.new_page(viewport={'width':360,'height':720},locale='zh-CN',is_mobile=True)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.route('**/*',serve)
    p.add_init_script(mock)
    def click(action):
        p.locator('[data-act="'+action+'"]').first.click(timeout=8000)
    p.goto(url)
    click('focus')
    click('photo:mandarin-water')
    click('pick:166')
    p.fill('#note','湖边的一对鸳鸯')
    p.fill('#place','水木清华')
    click('commit')
    click('fav')
    click('back')
    click('guide')
    if p.locator('.gl-tools').count():
        # Starting with 0.5.15 the default family tree is collapsed.
        p.fill('#search', p.evaluate('birds[166][1]'))
    click('bird:166')
    click('star')
    click('back')
    click('back')
    click('home')
    click('plan')
    p.fill('#where','圆明园')
    p.locator('.task').first.check()
    click('savePlan')
    click('user')
    click('dark')
    click('switch')
    if v3:click('cover:1')
    click('nickname')
    p.fill('#nick','小羽')
    click('nickSave')
    click('journal')
    if v4:
        click('sd:new')
        p.fill('#bookTitle','保留原稿')
        click('sd:check.0')
        click('sd:create')
        p.wait_for_selector('#artboard[data-ready=yes]')
        click('back')
    click('manual')
    p.fill('#name','苍鹭')
    p.fill('#note','这篇草稿还没写完')
    click('back')
    original=p.evaluate('localStorage.data')
    state=json.loads(original)
    assert state['draft']['name']=='苍鹭' and state['records'][0]['fav']
    current=after
    p.reload()
    p.wait_for_selector('.hero')
    assert p.evaluate('localStorage.data')==original
    if v4:
        click('journal')
        click('sd:read.0')
        p.wait_for_selector('#artboard[data-ready=yes]')
        assert '保留原稿' in p.locator('.kit-heading').inner_text()
        assert p.evaluate('localStorage.data')==original
        click('back')
    click('user')
    assert p.locator('.calling strong').inner_text()=='小羽'
    assert p.evaluate('darkBar && data.cover===1 && data.stars[0]===166')
    click('seen')
    click('speciesRecords:'+state['records'][0]['id'])
    click('open:'+state['records'][0]['id'])
    p.wait_for_selector('#journal[data-ready]')
    assert p.locator('.wrap').inner_text()=='湖边的一对鸳鸯'
    click('export')
    assert not p.is_checked('#includeNote') and not p.is_checked('#includePlace')
    p.reload()
    click('plan')
    assert p.input_value('#where')=='圆明园' and p.locator('.task').first.is_checked()
    click('back')
    click('resume')
    assert p.input_value('#note')=='这篇草稿还没写完'
    assert p.evaluate('localStorage.data')==original
    click('commit')
    p.reload()
    p.wait_for_selector('.hero')
    assert p.evaluate('records().length===2 && data.draft===null')
    assert not errors,errors
    print(old.name,'-> 0.5.29 bundled UI passed. Old document unchanged until new save. New and old records reopened.')
    browser.close()
