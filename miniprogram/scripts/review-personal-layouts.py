"""Audit source projections of profile, account, inbox and group chat available windows."""
import argparse
import asyncio
import json
from pathlib import Path
from playwright.async_api import async_playwright


async def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('directory')
    parser.add_argument('--browser', default='/usr/bin/chromium')
    parser.add_argument('--workers', type=int, default=3)
    parser.add_argument('--theme', choices=['light','dark'], default='light')
    args = parser.parse_args()
    root = Path(args.directory).resolve()
    rows = json.loads((root / 'personal-review-manifest.json').read_text())
    queue = asyncio.Queue()
    for row in rows:
        queue.put_nowait(row)
    failures, checked = [], 0
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(executable_path=args.browser, args=['--no-sandbox', '--allow-file-access-from-files'])

        async def worker():
            nonlocal checked
            page = await browser.new_page(reduced_motion='reduce', color_scheme=args.theme)
            used = 0
            while not queue.empty():
                row = queue.get_nowait()
                if used and used % 50 == 0:
                    await page.close()
                    page = await browser.new_page(reduced_motion='reduce', color_scheme=args.theme)
                used += 1
                await page.set_viewport_size({'width': row['width'], 'height': row['height']})
                await page.goto((root / row['filename']).as_uri())
                await page.evaluate('document.fonts.ready')
                data = await page.evaluate('''()=>{
                  const rect=e=>{const b=e.getBoundingClientRect();return {x:b.x,y:b.y,w:b.width,h:b.height,right:b.right,bottom:b.bottom}};
                  const one=s=>{const e=document.querySelector(s);return e?rect(e):null};
                  const reach=(owner,selector)=>{const o=document.querySelector(owner),items=o?.querySelectorAll(selector),e=items?.[items.length-1];if(!o||!e)return null;o.scrollTop=o.scrollHeight;return {owner:rect(o),item:rect(e)};};
                  const messages=document.querySelector('.thread-messages');if(messages)messages.scrollTop=messages.scrollHeight;const lastMessage=messages?.querySelectorAll('.message-line');const last=lastMessage?.[lastMessage.length-1];
                  const pair=(a,b)=>{const first=document.querySelector(a),second=document.querySelector(b);if(!first||!second)return null;const start=second.scrollTop;first.scrollTop=first.scrollHeight;return {first:rect(first),second:rect(second),independent:second.scrollTop===start,firstScroll:getComputedStyle(first).overflowY,secondScroll:getComputedStyle(second).overflowY};};
                  const wholeGroupRows=[...document.querySelectorAll('.inbox-group-scroll,.index-group-scroll')].map(o=>{const row=o.querySelector('.conversation-row');return row?{h:o.clientHeight,row:row.getBoundingClientRect().height,count:o.querySelectorAll('.conversation-row').length}:null;}).filter(Boolean);
                  const listWeights=[...document.querySelectorAll('.conversation-row-head>span:first-child')].map(e=>getComputedStyle(e).fontWeight);
                  const textArea=document.querySelector('.chat-input>textarea');const textStyle=textArea?getComputedStyle(textArea):null;
                  const inboxPair=pair('.inbox-group-scroll','.inbox-direct-scroll'),indexPair=pair('.index-group-scroll','.index-direct-scroll');
                  const actions=[...document.querySelectorAll('.friend-actions,.invitation-actions')].map(e=>[...e.querySelectorAll('button')].map(rect));
                  const rowAnatomy=[...document.querySelectorAll('.conversation-row')].every(e=>{const b=rect(e),time=e.querySelector('.conversation-time'),preview=e.querySelector('.conversation-row-preview');return (!time||rect(time).right<=b.right+1)&&(!preview||rect(preview).right<=b.right+1);});
                  const redCounters=[...document.querySelectorAll('.unread,.notification-count')].every(e=>getComputedStyle(e).backgroundColor==='rgb(216, 69, 63)');

                  return {inboxTight:!!document.querySelector('.social-inbox.inbox-tight'),themeSurface:getComputedStyle(document.body).getPropertyValue('--ui-surface').trim(),lastMessage:last?rect(last):null,voice:one('.dictation-overlay'),voiceTop:one('.dictation-top'),voiceFocus:one('.dictation-focus'),voiceDirections:one('.dictation-directions'),voiceRecovery:one('.dictation-recovery'),inboxCollapsed:!!document.querySelector('.social-inbox .groups-collapsed'),wholeGroupRows,listWeights,textArea:textArea?{rect:rect(textArea),line:parseFloat(textStyle.lineHeight),overflow:textStyle.overflowY}:null,composerActions:one('.chat-input-actions'),crop:one('.crop-dialog'),cropHeading:one('.crop-heading'),cropFooter:one('.crop-footer'),cropBody:one('.crop-scroll'),cropTail:reach('.crop-scroll','.crop-caption'),picker:one('.location-picker'),pickerPanel:one('.picker-panel'),pickerLocate:one('.picker-locate'),pickerButtons:[...document.querySelectorAll('.picker-actions>button')].map(rect),inbox:one('.social-inbox'),inboxGroups:one('.inbox-group-section'),inboxDirect:one('.inbox-direct-section'),inboxPair,indexPair,actions,rowAnatomy,redCounters,groupTail:reach('.inbox-group-scroll','.conversation-row:last-of-type'),directTail:reach('.inbox-direct-scroll','.conversation-hidden'),indexGroupTail:reach('.index-group-scroll','.conversation-row:last-of-type'),indexDirectTail:reach('.index-direct-scroll','.conversation-row:last-of-type'),speech:one('.chat-speech-scroll'),speechTail:reach('.chat-speech-scroll','.speech-preview>.speech-button'),overflow:document.documentElement.scrollWidth,headers:document.querySelectorAll('.header').length,unresolved:document.body.innerText.includes('{{'),broken:[...document.images].filter(e=>e.src&&!e.naturalWidth).map(e=>e.src),profile:one('.personal-split'),identity:one('.personal-split>.profile-identity'),album:one('.personal-split>.profile-album'),profileTail:reach('.personal-split>.profile-identity','.menu-row'),albumTail:reach('.personal-split>.profile-album','.stat-note'),studio:one('.studio'),studioPreview:one('.studio-split>.studio-preview-pane'),studioControl:one('.studio-control-pane'),studioTail:reach('.studio-control-pane','.studio-control-body>button:last-child,.public-item:last-child'),studioFooter:one('.studio-footer'),thread:one('.social-thread'),threadMain:one('.social-thread>.social-main'),threadIndex:one('.thread-index'),indexTail:reach('.thread-index','.thread-index-add'),messages:messages?rect(messages):null,dock:one('.chat-dock'),input:one('.chat-input'),sheet:one('.social-settings'),reader:one('.chat-reader'),readerHeading:one('.reader-heading'),readerContent:one('.reader-content'),bubbles:[...document.querySelectorAll('.bubble')].map(rect),bubbleText:[...document.querySelectorAll('.message-body')].map(e=>({b:rect(e),text:e.textContent})),links:[...document.querySelectorAll('.notification-tools>button')].map(rect),fields:[...document.querySelectorAll('.account-form>input,.account-form>textarea,.crop-stage,.avatar-grid,.profile-stats')].map(rect),tab:one('.tab-shell')};
                }''')
                w, h = row['width'], row['height']
                errors = []
                if data['overflow'] > w + 1:
                    errors.append('horizontal overflow')
                if data['headers'] != 1:
                    errors.append('missing or duplicated shared header')
                if data['unresolved']:
                    errors.append('unresolved visible expression')
                if data['broken']:
                    errors.append('unloaded fixture image')
                for key in ['profile', 'identity', 'album', 'studio', 'studioPreview', 'studioControl', 'studioFooter', 'thread', 'threadMain', 'threadIndex', 'messages', 'dock', 'input', 'sheet', 'reader', 'inbox', 'inboxGroups', 'inboxDirect', 'speech', 'crop', 'cropHeading', 'cropFooter', 'cropBody', 'picker', 'pickerPanel', 'pickerLocate']:
                    b = data[key]
                    if b and (b['x'] < -1 or b['right'] > w + 1 or b['y'] < -1 or b['bottom'] > h + 1 or b['w'] < 0 or b['h'] < 0):
                        errors.append(key + ' outside available window')
                for first, second in [('identity', 'album'), ('studioPreview', 'studioControl'), ('threadIndex', 'threadMain')]:
                    a, b = data[first], data[second]
                    if a and b and a['right'] > b['x'] + 1:
                        errors.append(first + ' overlaps ' + second)
                for key in ['profileTail', 'albumTail', 'studioTail', 'indexTail', 'groupTail', 'directTail', 'indexGroupTail', 'indexDirectTail', 'speechTail', 'cropTail']:
                    r = data[key]
                    if r and (r['item']['y'] < r['owner']['y'] - 1 or r['item']['bottom'] > r['owner']['bottom'] + 1):
                        errors.append(key + ' cannot be reached by scrolling its pane')
                if data['studio'] and data['studioFooter'] and data['studio']['bottom'] > data['studioFooter']['y'] + 1:
                    errors.append('studio controls overlap footer')
                if args.theme=='dark' and not data['themeSurface']:
                    errors.append('dark interface palette did not reach the page')
                if data['lastMessage'] and data['dock'] and data['lastMessage']['bottom'] + 12 > data['dock']['y']:
                    errors.append('last message lacks composer margin')
                if data['voiceFocus'] and data['voiceDirections'] and data['voiceFocus']['bottom'] > data['voiceDirections']['y'] + 1:
                    errors.append('recording focus overlaps gesture directions')
                if data['voice'] and (data['voice']['x'] < -1 or data['voice']['right'] > w+1 or data['voice']['bottom'] > h+1):
                    errors.append('dictation overlay escapes the available window')
                if data['sheet'] and h >= 500 and data['sheet']['h'] > h*.64 + 3:
                    errors.append('conversation settings exceed compact height budget')
                if data['messages'] and data['dock'] and data['messages']['bottom'] > data['dock']['y'] + 1:
                    errors.append('messages overlap input dock')
                if data['dock'] and data['input'] and (data['input']['y'] < data['dock']['y'] - 1 or data['input']['bottom'] > data['dock']['bottom'] + 1):
                    errors.append('chat input is clipped')
                if data['dock'] and data['input'] and data['input']['w'] < data['dock']['w'] - 30:
                    errors.append('chat input shrank away from the available dock width')
                if data['thread'] and data['messages']['h'] < 30:
                    errors.append('chat lost the message viewport')
                if data['readerContent'] and data['readerHeading'] and data['readerHeading']['bottom'] > data['readerContent']['y'] + 1:
                    errors.append('reader heading covers content')
                if data['readerContent'] and data['readerContent']['h'] < 30:
                    errors.append('reader content has no scroll viewport')
                if len(data['links']) == 2 and (abs(data['links'][0]['y'] - data['links'][1]['y']) > 1 or min(b['w'] for b in data['links']) < (40 if data['inboxTight'] else (min(w, 796) - 65) / 2)):
                    errors.append('request shortcuts wrap into vertical columns')
                for b in data['fields']:
                    if b['x'] < -1 or b['right'] > w + 1:
                        errors.append('profile or account field outside window')
                for key in ['inboxPair', 'indexPair']:
                    pair = data[key]
                    if pair and (not pair['independent'] or pair['firstScroll'] not in ['auto', 'scroll'] or pair['secondScroll'] not in ['auto', 'scroll']):
                        errors.append(key + ' lacks independent scrolling')
                if data['threadIndex']:
                    expected = round(w / 3) if w >= 1000 else round(w / 2)
                    if abs(data['threadIndex']['w'] - expected) > 1:
                        errors.append('chat pane ratio differs from half/third policy')
                a, b = data['inboxGroups'], data['inboxDirect']
                if a and b:
                    if w >= 760 and data['inbox']['h'] >= 380 and not data['inboxCollapsed']:
                        expected = round(w / 3) if w >= 1000 else round(w / 2)
                        if abs(b['x'] - expected) > 1 or abs(a['y'] - b['y']) > 1:
                            errors.append('wide inbox does not use two measured panes')
                    elif a['bottom'] > b['y'] + 1:
                        errors.append('groups do not precede direct messages')
                for actions in data['actions']:
                    if len(actions) == 2 and (actions[0]['right'] + 7 > actions[1]['x'] or abs(actions[0]['y'] - actions[1]['y']) > 1):
                        errors.append('invitation actions have no row gap')
                if not data['rowAnatomy']:
                    errors.append('conversation timestamp or preview escapes its row')
                if not data['redCounters']:
                    errors.append('unread counter lost the red notification color')
                for r in data['wholeGroupRows']:
                    if r['count'] and r['h'] >= r['row'] and abs(r['h'] / r['row'] - round(r['h'] / r['row'])) > .03:
                        errors.append('group viewport ends in a fractional row')
                if len(set(data['listWeights'])) > 1 or any(int(v) < 600 for v in data['listWeights']):
                    errors.append('conversation name weights are inconsistent')
                if data['textArea']:
                    t = data['textArea']
                    if t['rect']['h'] < 22 or t['rect']['h'] > 111 or t['overflow'] not in ['auto', 'scroll']:
                        errors.append('composer text height or internal scrolling is invalid')
                    if data['composerActions'] and t['rect']['bottom'] > data['composerActions']['y'] + 1:
                        errors.append('text covers reserved composer actions')
                if data['cropBody'] and data['cropFooter'] and data['cropBody']['bottom'] > data['cropFooter']['y'] + 1:
                    errors.append('crop tools overlap fixed footer')
                if len(data['pickerButtons']) == 2 and data['pickerButtons'][0]['right'] + 7 > data['pickerButtons'][1]['x']:
                    errors.append('picker action gap missing')
                if errors:
                    failures.append({'state': row['state'], 'profile': row['id'], 'window': [w, h], 'errors': sorted(set(errors))}); print(json.dumps({'failure': failures[-1]}), flush=True)
                checked += 1
                if checked % 500 == 0:
                    print(json.dumps({'checked': checked, 'failures': len(failures)}), flush=True)
            await page.close()

        await asyncio.gather(*(worker() for _ in range(args.workers)))
        await browser.close()
    result = {'theme':args.theme,'cases': checked, 'profiles': len({r['id'] for r in rows}), 'states': len({r['state'] for r in rows}), 'failures': failures, 'scope': 'Compiled controllers and WXML/WXSS browser projections. Native keyboard, physical hinges, real accounts and delivery remain separate acceptance checks.'}
    (root / ('personal-layout-result.json' if args.theme=='light' else 'personal-dark-layout-result.json')).write_text(json.dumps(result, ensure_ascii=False, indent=2))
    print(json.dumps({'cases': checked, 'failures': len(failures), 'first': failures[:15]}, ensure_ascii=False))
    if failures:
        raise SystemExit(1)


asyncio.run(main())
