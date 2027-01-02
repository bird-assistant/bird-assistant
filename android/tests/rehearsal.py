"""Quiz uses only reviewed packaged files, no server or account state."""
import os
from playwright.sync_api import sync_playwright
from field_ui import FieldUI


def check(browser,w,h,dark):
    ui = FieldUI(browser,'quiz',w,h,dark)
    p, ev, tap, shot = ui.page, ui.ev, ui.tap, ui.shot
    p.add_init_script("Math.random=()=>.6")
    ev("Math.random=()=>.6;go('guide',true)")
    assert ev("""()=>{const all=Rehearsal.pool();
        return all.length===34&&new Set(all.map(Plumage.key)).size===34&&all.every(b=>{
            const img=Plumage.image(b),options=Rehearsal.choices(b,all);
            return img.credit&&img.licenseUrl&&img.sourceUrl&&Plumage.clue(b).length===2&&
              options.length===3&&options.includes(b)&&new Set(options).size===3
        })}""")
    assert ev("""async()=>{for(const b of Rehearsal.pool()){
        const img=new Image();img.src=Plumage.image(b).src;
        await img.decode();if(!img.naturalWidth)return false
    }return true}""")
    events=[]
    p.on('request',lambda req:events.append(req.url))
    ev("Field.query=()=>{throw Error('network in exercise')};Field.fieldRead=Field.query;true")
    tap('quiz:open')
    shot('question')
    tap('quiz:hint')
    assert p.locator('.quiz-hint').is_visible()
    tap('quiz:photo')
    tap('close')

    def answer(ok):
        i = ev('''ok=>{const g=FieldPages.current().game;
                    return g.options.findIndex(b=>(b===g.questions[g.index])===ok)}''',ok)
        tap('quiz:pick,'+str(i))
        ev("act('quiz:pick,2')")
        assert ev('()=>{const g=FieldPages.current().game;return g.answers.length===g.index+1}')

    answer(False)
    shot('clue')
    tap('quiz:compare')
    shot('comparison')
    assert p.locator('.quiz-compare article').count()==2
    ev('back()')
    tap('quiz:next')
    for n in range(4):
        answer(True)
        if n==0:
            tap('quiz:star')
            assert ev('data.stars.length===1')
            tap('quiz:star')
        tap('quiz:next')
    assert ev("data.quizMissed.length===1&&data.records.length===0&&data.stars.length===0")
    shot('result')
    tap('quiz:review,0')
    tap('close')
    tap('quiz:retry')
    answer(True)
    tap('quiz:next')
    assert ev("!data.quizMissed.length&&FieldPages.current().game.done")
    tap('quiz:again')
    answer(False)
    ev("back()")
    assert all('/api/' not in s for s in events)
    p.reload()
    p.wait_for_selector('.hero')
    ev("Rehearsal.act('open')")
    tap('quiz:book')
    tap('quiz:missed')
    assert ev('FieldPages.current().game.questions.length===1')
    tap('quiz:book')
    tap('quiz:clear')
    tap('quiz:erase')
    assert ev('!data.quizMissed.length')
    ui.close()


with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=os.environ['CHROME'], args=['--no-sandbox'])
    for size in [(393, 852, False), (320, 568, True), (812, 375, False)]:
        check(b, *size)
    b.close()
    print('34 curated local pictures, credits, clues, independent choices, practice and deletion passed')
