"""Compare the packaged drag path to the original TypeScript at identical target bounds.

Run from a full checkout with Node 24 and an Android build. No screenshots or
pre-computed angle table are used as the oracle. deck.py covers the release.
"""

import os
import subprocess
from pathlib import Path

from fixtures import handler, mock
from playwright.sync_api import sync_playwright

source = (
    Path(__file__).resolve().parents[2]
    / "miniprogram/miniprogram/services/paper-gesture.ts"
)
compiled = subprocess.check_output(
    [
        "node",
        "--input-type=module",
        "-e",
        (
            "import {stripTypeScriptTypes} from 'node:module';"
            "import {readFileSync} from 'node:fs';"
            "process.stdout.write(stripTypeScriptTypes(readFileSync(process.argv[1],'utf8')))"
        ),
        str(source),
    ],
    text=True,
)
# Wrap in an isolated scope. Running the old module must not replace any app code.
reference = (
    "(()=>{\n"
    + compiled.replace("export ", "")
    + """
window.originalGesture = (dy, g) => {
    const drag = paperDrag(0, dy, innerHeight);
    const lift = dy < 0 ? .13 + .87*Math.min(.96, -dy/Math.max(100,Math.abs(g.core-36-g.origin))) : 0;
    if (drag.down) return paperDeletePose(drag.progress,0,g.target-g.origin,g.w,g.h);
    return paperSharePose(lift,g.origin,g.w,g.h,g.top,g.core).style;
};
})();"""
)
measure = """() => {
    const rect = s => document.querySelector(s).getBoundingClientRect();
    const r=rect('.front'), fog=rect('.fog'), mouth=rect('.catcher');
    const leaves = document.querySelectorAll('.front .inner-page').length;
    return {w:r.width,h:r.height,origin:r.top+.6*r.height,top:fog.top,core:fog.top+.61*fog.height,
        target:Math.min(rect("#folio").bottom,rect("nav").top,innerHeight)-mouth.height-Math.max(5,r.height*(.021+.008*leaves))};
}"""
compare = """([dy,g]) => {
    const card=document.querySelector('.front'), style=getComputedStyle(card);
    const expected=document.createElement('div');
    expected.style.cssText=originalGesture(dy,g);
    const a=new DOMMatrix(style.transform), b=new DOMMatrix(expected.style.transform);
    const [ox,oy]=style.transformOrigin.split(' ').map(parseFloat);
    const project=(matrix,x,y,dx,dy)=>{
        const p=new DOMPoint(x-dx,y-dy).matrixTransform(matrix);
        return [dx+p.x/p.w,dy+p.y/p.w];
    };
    let worst=0;
    for(const x of [0,g.w])for(const y of [0,g.h]){
        const [u,v]=project(a,x,y,ox,oy),[r,s]=project(b,x,y,.5*g.w,.6*g.h);
        worst=Math.max(worst,Math.hypot(u-r,v-s));
    }
    return [worst,card.style.transform,expected.style.transform];
}"""
with sync_playwright() as engine:
    browser = engine.chromium.launch(
        executable_path=os.environ["CHROME"], args=["--no-sandbox"]
    )
    for width, height in [(393, 852), (320, 568), (812, 375), (673, 791)]:
        page = browser.new_page(
            viewport={"width": width, "height": height}, is_mobile=True, has_touch=True
        )
        page.set_default_timeout(9000)
        page.route("**/*", handler)
        page.add_init_script(mock)
        page.goto("https://appassets.androidplatform.net/index.html")
        page.wait_for_selector(".hero")
        page.evaluate(reference)
        page.evaluate("""() => {
            let d=PaperKit.makeJournal([{src:'mandarin-water.jpg',width:1200,height:800,persisted:true}],'西岸');
            for(let i=1;i<4;i++)d=PaperKit.addJournalPage(d,true);
            patch({books:[d]});act('journal');
        }""")
        page.wait_for_selector(".front[data-ready=yes]")
        r = page.locator(".front").bounding_box()
        x, y = round(r["x"] + r["width"] / 2), round(r["y"] + r["height"] / 2)
        page.mouse.move(x, y)
        page.mouse.down()
        page.wait_for_selector("#folio.lift")
        g = page.evaluate(measure)
        steps = [
            -12,
            -32,
            -54,
            -72,
            -105,
            -142,
            -196,
            -260,
            -190,
            -66,
            -15,
            15,
            30,
            55,
            74,
            100,
            125,
            148,
            172,
            198,
            216,
            152,
            91,
            29,
            -60,
            0,
        ]
        samples = [n for n in steps if 0 < y + n < height]
        peak = 0
        for dy in samples:
            page.mouse.move(x, y + dy)
            delta, actual, wanted = page.evaluate(compare, [dy, g])
            assert delta < 0.2, (width, dy, delta, actual, wanted)
            peak = max(peak, delta)
        page.mouse.up()
        assert not page.locator("[role=dialog]").count()
        print(
            width,
            len(samples),
            "samples, max corner error",
            round(peak, 4),
            "CSS px",
            flush=True,
        )
        page.close()
    browser.close()
