"""End-to-end Playwright verification for Encounter multi-photo/audio corroboration, reports, and directory repair."""
import os
from playwright.sync_api import sync_playwright
from fixtures import assets, mock, handler

shots = assets.parent / 'recognition'
shots.mkdir(exist_ok=True)

BRIDGE_SETUP = """() => {
  const sha = c => c.repeat(64);
  const store = {
    healthy: true,
    problem: '',
    usage: {bytes: 0, files: 0},
    index: {version: 1, revision: 0, draft: null, reports: []},
    reports: {},
    orphans: {count: 1, bytes: 120000, items: [{name: sha('9')+'.wav', sha: sha('9'), bytes: 120000}]},
    exports: [],
    onlineCalls: [],
    repairApplied: false,
  };
  window.__enc = store;
  Field.recognizeOnline = (kind, args, ticket) => {
    store.onlineCalls.push([kind, JSON.parse(args), ticket]);
    setTimeout(() => {
      const principal = sha('f');
      const payload = kind === 'photo'
        ? {
            kind: 'photo', model: 'dongniao-photo', state: 'candidate', analysisId: 'vis_' + ticket,
            candidates: [{name: '鸳鸯', latin: 'Aix galericulata', score: 0.94, type: 'dongniao_confidence'}],
            subjects: [{rank: 1, state: 'candidate', box: {x1: 0.1, y1: 0.2, x2: 0.7, y2: 0.8},
              candidates: [{name: '鸳鸯', latin: 'Aix galericulata', score: 0.94, type: 'dongniao_confidence'}]}],
            evidence: {version: 1, client_reference: 'ref_' + ticket, source_sha256: sha('c'), principal_sha256: principal}
          }
        : {
            kind: 'audio', model: 'BirdNET_GLOBAL_6K_V2.4', state: 'candidate', analysisId: 'aud_' + ticket,
            durationSeconds: 4.0,
            candidates: [{name: '鸳鸯', latin: 'Aix galericulata', score: 0.88, type: 'birdnet_confidence', windows: 2}],
            evidence: {version: 1, client_reference: 'ref_' + ticket, source_sha256: sha('d'), principal_sha256: principal}
          };
      receive('onlineRec' + ticket, JSON.stringify({result: payload}));
    }, 5);
  };
  Field.social = (op, args, ticket) => {
    if (op === 'pair') receive('account' + ticket, JSON.stringify({result: {id: 'bird_' + '1'.repeat(32), profile: {nickname: '相遇测试'}}}));
  };
  Field.logout = () => {};
  Field.encounter = (op, raw, ticket) => {
    const args = raw ? JSON.parse(raw) : {};
    const reply = obj => setTimeout(() => receive('enc' + ticket, JSON.stringify(obj)), 1);
    if (op === 'load') return reply({result: {healthy: store.healthy, problem: store.problem, usage: store.usage, index: store.index}});
    if (op === 'capabilities') return reply({result: {version: 1, owner: 'bird_' + '1'.repeat(32), principal_sha256: sha('f'), maxPhotos: 4, maxAudio: 1}});
    if (op === 'preserve') {
      const isPhoto = args.kind === 'photo';
      const s = isPhoto ? (args.path.includes('kingfisher') ? sha('2') : sha('1')) : sha('a');
      const ext = isPhoto ? 'jpg' : 'wav';
      const kept = {path: isPhoto ? (args.path.includes('kingfisher') ? 'common-kingfisher.jpg' : 'mandarin-water.jpg') : 'encounter/' + s + '.wav', sha: s, bytes: isPhoto ? 48000 : 64000, ext};
      if (isPhoto) {
        kept.analysis = {photo: kept.path, targets: [
          {x: .1, y: .2, w: .5, h: .6, ranks: [[166, 220], [567, 45]]},
          {x: .65, y: .25, w: .25, h: .4, ranks: [[567, 180], [166, 20]]}
        ], ranks: [[166, 220]]};
      }
      store.usage.bytes += kept.bytes; store.usage.files += 1;
      return reply({result: kept});
    }
    if (op === 'saveDraft') {
      store.index.draft = args.draft; store.index.revision += 1;
      return reply({result: {healthy: store.healthy, problem: store.problem, usage: store.usage, index: store.index}});
    }
    if (op === 'saveReport') {
      const snap = Object.assign({}, args.draft, {sources: args.draft.sources.filter(x => x.selected)});
      const rec = {version: 1, id: args.id, created: '2026-12-27T11:30:00Z', title: (args.draft.title || '').trim() || '这次相遇的线索', draft: snap};
      store.reports[args.id] = rec;
      store.index.reports = [{id: rec.id, created: rec.created, title: rec.title, count: snap.sources.length}, ...store.index.reports.filter(r => r.id !== args.id)];
      store.index.draft = args.draft; store.index.revision += 1;
      return reply({result: {report: rec, state: {healthy: store.healthy, problem: store.problem, usage: store.usage, index: store.index}}});
    }
    if (op === 'readReport') return reply({result: store.reports[args.id]});
    if (op === 'deleteReport') {
      delete store.reports[args.id];
      store.index.reports = store.index.reports.filter(r => r.id !== args.id);
      return reply({result: {healthy: store.healthy, problem: store.problem, usage: store.usage, index: store.index}});
    }
    if (op === 'scanOrphans') return reply({result: store.orphans});
    if (op === 'cleanOrphans') {
      const removed = store.orphans.count;
      store.orphans = {count: 0, bytes: 0, items: []};
      return reply({result: {removed, state: {healthy: store.healthy, problem: store.problem, usage: store.usage, index: store.index}}});
    }
    if (op === 'export') {
      store.exports.push(args);
      setTimeout(() => receive('encExport', 'saved'), 5);
      return reply({result: {started: true}});
    }
    if (op === 'inspectDirectory') {
      const opts = store.healthy ? [] : [
        {key: 'state-1.json', label: '已保存的目录', revision: 4, reports: 1, sources: 2, pending: false, draft: true},
        {key: 'reports', label: '只找回完整报告 · 不恢复草稿', revision: 1, reports: 1, sources: 0, pending: false, draft: false}
      ];
      return reply({result: {healthy: store.healthy, options: opts, archives: store.repairApplied ? 1 : 0, unlisted: store.healthy ? 0 : 1, unreadableReports: 0, usage: store.usage, message: store.healthy ? '相遇管理目录完整，无需修复。' : '检测到目录槽位异常，请选择完整副本恢复。'}});
    }
    if (op === 'prepareRepair') {
      return reply({result: {key: args.key, label: '已保存的目录 · 版本 4', reports: 1, sources: 2, missing: 0, changed: 0, missingReports: 0, changedReports: 0, draft: true, snapshots: 2, nextRevision: 5}});
    }
    if (op === 'applyRepair') {
      store.healthy = true; store.problem = ''; store.repairApplied = true;
      return reply({result: {notice: '相遇管理目录已恢复，原件与报告没有移动或删除。修复前目录字节已归档在本机。', state: {healthy: true, problem: '', usage: store.usage, index: store.index}}});
    }
    if (op === 'clearAll') {
      store.index = {version: 1, revision: 0, draft: null, reports: []}; store.reports = {};
      return reply({result: {ok: true}});
    }
  };
}"""

def run_viewport(browser, w, h, dark):
    p = browser.new_page(viewport=dict(width=w, height=h), is_mobile=True, has_touch=True, reduced_motion='reduce')
    p.set_default_navigation_timeout(18000)
    p.set_default_timeout(6000)
    errors = []
    p.on('pageerror', lambda e: errors.append(str(e)))
    p.route('**/*', handler)
    p.add_init_script(mock)
    p.goto('https://appassets.androidplatform.net/index.html')
    p.wait_for_selector('.hero')
    ev = p.evaluate
    ev(BRIDGE_SETUP)
    if dark:
        ev("patch({dark:true})")
        p.add_style_tag(content='body{font-size:19px} small{font-size:15px}')
    def click(act_name):
        p.locator(f'[data-act="{act_name}"]').first.click()

    # 1. Pure engine invariants: separate native scales, duplicate SHA dedup, IoU target suggestion, disagreement detection
    engine_ok = ev("""() => {
      const s1 = {id:'a',kind:'photo',name:'图1',path:'encounter/1.jpg',originalSha:'a'.repeat(64),uploadSha:'',selected:true,target:1,capturedAt:'2026-12-27T10:00:00Z',sessionId:'s1',
        localResult:{kind:'photo',analysisId:'l1',state:'candidate',model:{name:'本机'},candidates:[],subjects:[
          {rank:1,state:'candidate',box:{x1:.1,y1:.1,x2:.5,y2:.5},candidates:[{rank:1,name:'鸳鸯',scientificName:'Aix galericulata',score:.82,scoreType:'local_score',mapped:true}]},
          {rank:2,state:'candidate',box:{x1:.6,y1:.6,x2:.9,y2:.9},candidates:[{rank:1,name:'苍鹭',scientificName:'Ardea cinerea',score:.71,scoreType:'local_score',mapped:true}]}
        ]}};
      const s2 = {id:'b',kind:'photo',name:'图2',path:'encounter/2.jpg',originalSha:'b'.repeat(64),uploadSha:'',selected:true,target:1,capturedAt:'2026-12-27T10:00:05Z',sessionId:'s1',
        localResult:{kind:'photo',analysisId:'l2',state:'candidate',model:{name:'本机'},candidates:[],subjects:[
          {rank:1,state:'candidate',box:{x1:.12,y1:.11,x2:.52,y2:.51},candidates:[{rank:1,name:'鸳鸯',scientificName:'Aix galericulata',score:.79,scoreType:'local_score',mapped:true}]}
        ]}};
      const dup = {...s2, id:'dup'};
      const aud = {id:'c',kind:'audio',name:'录音',path:'encounter/3.wav',originalSha:'c'.repeat(64),uploadSha:'',selected:true,target:null,
        onlineResult:{kind:'audio',analysisId:'a1',state:'candidate',model:{name:'BirdNET'},subjects:[],
          candidates:[{rank:1,name:'鸳鸯',scientificName:'Aix galericulata',score:.88,scoreType:'birdnet_confidence',mapped:true}]}};
      const rep = Encounter.combineEvidence([s1, s2, dup, aud], true);
      const sug = Encounter.targetSuggestion(s1, s2);
      return rep.status === 'cross-modal-overlap' && rep.duplicates.length === 1 && rep.photos === 2 && rep.audio === 1 &&
        rep.rows[0].visualFrames === 2 && rep.rows[0].audio === true && rep.rows[0].supports.length === 3 &&
        rep.policy === 'separate-native-scales' && rep.automaticConfirmation === false && sug && sug.rank === 1;
    }""")
    assert engine_ok, "Encounter corroboration engine invariant failed"

    # 2. Enter from identify page -> preserve photo + sound into encounter draft
    ev("""() => {
      act('focus');
      receive('photo', JSON.stringify({photo:'mandarin-water.jpg',width:1600,height:900,ranks:[[166,220]],
        targets:[{x:.1,y:.2,w:.5,h:.6,ranks:[[166,220]]}]}));
    }""")
    click('enc:fromIdentify')
    p.wait_for_selector('.enc-ledger')
    assert ev("page==='encounter'")
    assert ev("document.documentElement.scrollWidth<=innerWidth"), (w, h, dark)

    # 3. Add a second photo + audio via encMedia, pick targets on multi-bird photo, confirm link -> cross-modal overlap!
    ev("""() => {
      receive('encMedia', JSON.stringify({kind:'photo', kept:{path:'common-kingfisher.jpg', sha:'2'.repeat(64), bytes:52000},
        analysis:{photo:'common-kingfisher.jpg', targets:[{x:.12,y:.2,w:.48,h:.58,ranks:[[166,205]]}], ranks:[[166,205]]}}));
      receive('encMedia', JSON.stringify({kind:'audio', kept:{path:'encounter/'+'a'.repeat(64)+'.wav', sha:'a'.repeat(64), bytes:64000}, durationMs:4200}));
    }""")
    p.wait_for_timeout(120)
    # Select first photo (which has 2 targets) and pick target 1
    p.locator('[data-act^="enc:select,"]').first.click()
    p.locator('[data-act="enc:target,1"]').first.click()
    # Select audio and tag 鸳鸯 manually to verify offline cross-modal overlap
    p.locator('[data-act^="enc:select,"]').nth(2).click()
    click('enc:tagAudio')
    p.fill('#encHeard', '鸳鸯')
    click('enc:setAudioTag,166')
    click('enc:link')
    click('enc:linkGo')
    p.wait_for_timeout(80)
    assert '多模态交叉支持' in p.locator('.enc-ledger').inner_text()
    assert ev("document.documentElement.scrollWidth<=innerWidth"), (w, h, dark)
    assert ev('''() => {
      const strip=document.querySelector('.enc-strip');
      return strip.scrollWidth<=strip.clientWidth+1 &&
        [...strip.querySelectorAll('.enc-card-pick span')].every(label=>label.scrollHeight<=label.clientHeight+1) &&
        strip.querySelectorAll('.enc-card-pick[aria-pressed="true"]').length===1;
    }'''), (w, h, dark)
    p.screenshot(path=shots / f'encounter-{w}-{"dark" if dark else "light"}.png')

    # 4. Pair account and run explicit opt-in online bound review (photo + BirdNET)
    ev("act('connect');act('so:account')")
    p.click('[data-act="so:auth,pair"]');p.fill('#pairCode', '23456789ABCD')
    click('so:pair')
    p.wait_for_function("() => SocialUI.own()")
    ev("act('enc:open')")
    p.wait_for_selector('.enc-ledger')
    click('enc:online')
    assert '仅上传已勾选的 2 张照片' in p.locator('.sheet').inner_text()
    click('enc:onlineGo')
    p.wait_for_function("() => window.__enc.onlineCalls.length === 3")
    p.wait_for_timeout(120)
    assert '懂鸟评分 94.0%' in p.locator('.enc-ledger').inner_text() or '已绑定本次在线结果' in p.locator('#root').inner_text()

    # 5. Save independent report, open reports drawer, export JSON, scan & clean orphans
    p.fill('#encTitle', '湿地多图相遇')
    p.fill('#encNote', '两张照片加一段鸣声')
    click('enc:saveRep')
    p.wait_for_timeout(120)
    assert '已保存独立报告' in p.locator('#root').inner_text()
    click('enc:reports')
    assert '湿地多图相遇' in p.locator('#root').inner_text()
    p.locator('[data-act^="enc:exportRep,"]').first.click()
    p.wait_for_timeout(80)
    assert ev("window.__enc.exports.length === 1 && window.__enc.exports[0].kind === 'report'")
    click('enc:orphans')
    assert '清理未引用的相遇原件' in p.locator('.sheet').inner_text()
    click('enc:orphansGo')
    p.wait_for_timeout(80)
    assert ev("window.__enc.orphans.count === 0")

    # 6. Simulate corrupted index slot -> directory repair workflow
    ev("window.__enc.healthy = false; window.__enc.problem = 'state-0.json 校验失败'")
    click('enc:repair')
    p.wait_for_selector('.enc-kv')
    assert '需要修复' in p.locator('#root').inner_text()
    click('enc:repairPick,state-1.json')
    click('enc:repairPrep')
    p.wait_for_timeout(80)
    assert '待归档旧目录' in p.locator('#root').inner_text()
    click('enc:repairAsk')
    click('enc:repairGo')
    p.wait_for_timeout(100)
    assert ev("window.__enc.healthy === true && window.__enc.repairApplied === true")
    assert '完整正常' in p.locator('#root').inner_text()
    assert ev("document.documentElement.scrollWidth<=innerWidth"), (w, h, dark)
    # Every visible button meets 44x44 tap target minimum (excluding overlay bounding-box buttons)
    bad_buttons = ev("""() => Array.from(document.querySelectorAll('#root button')).filter(b => {
      if (b.closest('.target-frame')) return false;
      const r = b.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && (r.width < 43.5 || r.height < 43.5);
    }).map(b => [b.dataset.act, b.getBoundingClientRect().width, b.getBoundingClientRect().height])""")
    assert not bad_buttons, f"Buttons under 44px: {bad_buttons}"
    assert not errors, errors
    print('Encounter multi-photo/audio, online binding, reports and repair passed', w, h, dark, flush=True)
    p.close()

if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ['CHROME'], args=['--no-sandbox', '--disable-gpu'])
        for w, h in [(320, 568), (412, 850), (812, 375)]:
            for dark in (False, True):
                run_viewport(browser, w, h, dark)
        browser.close()
