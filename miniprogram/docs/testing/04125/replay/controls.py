import base64
import json
import os
import subprocess
from pathlib import Path

from defaults import apply_defaults
from playwright.sync_api import sync_playwright

fixtures = Path(__file__).resolve().parent
root = Path.cwd() / ".test-output/04125"
source = Path.cwd()


def marker(page):
    data = json.loads(
        subprocess.check_output(
            [
                "node",
                "-e",
                """const {mapPalette}=require('./.test-build/services/map-style'),{drawClusterIcon}=require('./.test-build/services/map-icons');console.log(JSON.stringify({fn:drawClusterIcon.toString(),light:mapPalette('light'),dark:mapPalette('dark')}))""",
            ],
            cwd=source,
        )
    )
    for k, name in [("dark", "owl-night"), ("light", "bird-day")]:
        data[k + "Src"] = (
            "data:image/png;base64,"
            + base64.b64encode(
                (source / "miniprogram/assets/brand" / (name + ".png")).read_bytes()
            ).decode()
        )
    page.set_viewport_size({"width": 640, "height": 248})
    page.set_content(
        """<style>*{box-sizing:border-box}body{margin:0;font:600 14px sans-serif}section{height:62px;display:flex;align-items:center;justify-content:space-evenly}b{width:92px}canvas{width:40px;height:40px} .light{background:#e8eee4;color:#2a5843}.dark{background:#1b302a;color:#c8e1d0}</style>"""
    )
    page.evaluate(
        """async data=>{const map_style_1={mapPalette:t=>data[t]},draw=eval('('+data.fn+')');for(const theme of ['light','dark']){const img=new Image();img.src=data[theme+'Src'];await img.decode();for(const channel of ['public','private']){let row=document.createElement('section');row.className=theme;document.body.append(row);row.innerHTML='<b>'+ (channel==='public'?'公开':'私人')+' · '+(theme==='light'?'日间':'夜间')+'</b>';for(let n of [1,7,23,99,128,1000,12637,8]){let c=document.createElement('canvas');row.append(c);draw(c,n,channel+(theme==='light'?'':'-dark'),n===8?undefined:img)}}}}""",
        data,
    )
    page.screenshot(path=str(root / "markers.png"))


def project(page, theme):
    base = root / ("review-" + theme)
    labels = json.loads((root / "labels.json").read_text())
    rows = []
    page.set_viewport_size({"width": 365, "height": 814})
    for name, selector in [
        ("picker", ".asset-grid button"),
        ("editor-text", ".width-handle"),
        ("editor-ornaments", ".size-handle"),
        ("home-row", ".record-focused button"),
        ("review-photo", ".evidence-remove"),
        ("compose-attachments", ".post-media-remove"),
        ("writing-bottom", ".writing-send"),
        ("chat-picker", ".tool-toggle"),
        ("note-220", ".memo-drag"),
        ("chat-settings", ".preference-row switch"),
        ("recording", ".video-recording"),
        ("review-audio", ".audio-play"),
        ("draft-read-failure", ".draft-read-error button"),
    ]:
        f = next(base.glob("actionReplay" + str(labels.index(name)) + "-*.html"))
        page.goto(f.as_uri())
        apply_defaults(page)
        page.evaluate("document.fonts.ready")
        page.evaluate(
            "document.getAnimations().forEach(a=>{if(a.effect.getTiming().iterations!==Infinity)a.finish()})"
        )
        el = page.locator(selector).first
        if not el.count():
            print(
                name,
                "absent",
                selector,
                page.eval_on_selector_all(
                    "button, [class*=switch], [class*=record]",
                    "els=>els.map(b=>b.className).slice(-28)",
                ),
            )
            continue
        el.scroll_into_view_if_needed()
        box = el.bounding_box()
        if not box:
            print(name, "no box")
            continue
        x = box["x"] + box["width"] / 2
        y = box["y"] + box["height"] / 2
        page.mouse.move(x, y)
        page.mouse.down()
        if name == "note-220":
            page.add_style_tag(content="*{user-select:none!important}")
        if name in ("review-photo", "compose-attachments", "draft-read-failure"):
            el.evaluate("el=>el.classList.add('press-feedback')")
        if name == "note-220":
            # Use only the projected in-motion style. Native WXS gestures require a real device.
            page.mouse.move(x + 35, y + 67)
            page.eval_on_selector(
                ".companion-open",
                """el=>{el.style.left='47px';el.style.top=(el.offsetTop+67)+'px';el.classList.add('companion-in-motion')}""",
            )
            x += 35
            y += 67
        page.wait_for_timeout(125)
        row = el.evaluate(
            """(e)=>{const r=e.getBoundingClientRect(),cx=r.x+r.width/2,cy=r.y+r.height/2,top=document.elementFromPoint(cx,cy),frame=e.parentElement.querySelector('.selection-frame'),m=e.querySelector('.width-handle-mark');let d=null;if(frame&&m){const a=m.getBoundingClientRect(),b=frame.getBoundingClientRect(),tr=new DOMMatrix(getComputedStyle(e.parentElement).transform),theta=Math.atan2(tr.b,tr.a),c=Math.cos(theta),s=Math.sin(theta),w=(b.width*c-b.height*Math.abs(s))/Math.cos(2*theta)/2,h=e.matches('.size-handle')?(b.height*c-b.width*Math.abs(s))/Math.cos(2*theta)/2:0;d=[Math.round(10*(a.x+a.width/2-(b.x+b.width/2+w*c-h*s)))/10,Math.round(10*(a.y+a.height/2-(b.y+b.height/2+w*s+h*c)))/10]}return {width:Math.round(r.width),height:Math.round(r.height),hit:e.contains(top),top:top?.className??null,offset:d}}"""
        )
        print(theme, name, row)
        rows.append(dict(name=name, **row))
        page.screenshot(
            path=str(base / ("pressed-" + name + ".png")),
            clip={
                "x": max(0, min(x - 109, 147)),
                "y": max(0, min(y - 68, 678)),
                "width": 218,
                "height": 136,
            },
        )
        page.mouse.up()
        if name == "review-photo":
            assert el.evaluate("e=>getComputedStyle(e).borderTopWidth") == "0px"
        if name == "chat-settings":
            assert el.evaluate(
                'e=>{const c=getComputedStyle(e,"::after");return (parseFloat(c.right)+parseFloat(c.width)<=e.offsetWidth&&parseFloat(c.top)+parseFloat(c.height)<=e.offsetHeight)}'
            )
    assert len(rows) == 13 and all(row["hit"] for row in rows)
    assert all(abs(n) < 1 for r in rows if r["offset"] for n in r["offset"])
    (base / "touch.json").write_text(json.dumps(rows))


with sync_playwright() as pw:
    chrome = pw.chromium.launch(
        executable_path=os.getenv("CHROMIUM_PATH"), args=["--disable-dev-shm-usage"]
    )
    marker(chrome.new_page(device_scale_factor=2))
    for t in ["light", "dark"]:
        project(chrome.new_page(), t)
    chrome.close()
