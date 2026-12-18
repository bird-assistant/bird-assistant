import json
import os
import re
import sys
from pathlib import Path

from defaults import apply_defaults
from playwright.sync_api import sync_playwright

fixtures = Path(__file__).resolve().parent
root = Path.cwd() / ".test-output/04125"
labels = json.loads((root / "labels.json").read_text())


def audit(d):
    rows = []
    for f in sorted(d.glob("actionReplay*.html")):
        i, k, w, h = re.search(
            "actionReplay(\\d+)-(\\w+)-(\\d+)x(\\d+)", f.name
        ).groups()
        w = int(w)
        h = int(h)
        name = labels[int(i)]
        page.set_viewport_size({"width": w, "height": h})
        page.goto(f.as_uri())
        apply_defaults(page)
        page.evaluate("document.fonts.ready")
        page.evaluate(
            "document.getAnimations().forEach(a=>{if(a.effect.getTiming().iterations!==Infinity)a.finish()})"
        )
        if name.startswith("finder-") or name == "filtered":
            page.evaluate(
                '(top)=>{let panel=document.querySelector(".finder");if(panel)panel.style.top=top+"px"}',
                next(
                    pr["statusBarHeight"]
                    for pr in json.loads((fixtures / "profiles.json").read_text())[
                        "profiles"
                    ]
                    if pr["id"] == k
                )
                + 44,
            )
        if name in ["editor-share-bottom", "share-bottom"]:
            page.evaluate(
                "document.querySelector('img[src*=contacts-field]')?.scrollIntoView({block:'center'})"
            )
        if name == "profile-detail":
            page.evaluate(
                "document.querySelector('.metadata')?.scrollIntoView({block:'center'})"
            )
        if name == "style-choice":
            page.evaluate(
                "document.querySelector('.setup-actions')?.previousElementSibling?.scrollTo(0,200)"
            )
        if name == "trip-detail":
            page.evaluate(
                "document.querySelector('.trip-scope')?.scrollIntoView({block:'center'})"
            )
        if name == "writing-bottom":
            page.evaluate(
                "document.querySelector('.writing-send')?.scrollIntoView({block:'center'})"
            )
        if name == "editor-weather":
            page.evaluate(
                "document.querySelectorAll('.decoration-grid button').item(14)?.scrollIntoView({block:'center'})"
            )
        if name == "editor-palette":
            page.evaluate(
                "document.querySelector('.paper-colors,.paper-color,.paper-palette,.page-palette,.paper-inks,.editor-colors')?.scrollIntoView({block:'center'})"
            )
        if name in ("compose-title", "compose-body"):
            page.evaluate(
                "document.querySelector(innerHeight<480?'#compose-input-' + '"
                + name.replace("compose-", "")
                + "' :'#compose-fields')?.scrollIntoView({block:'start'})"
            )
        if name == "public-preview":
            page.evaluate("document.querySelector('.public-result')?.scrollIntoView()")
        if name == "chat-picker":
            page.evaluate(
                "document.querySelector('.chat-tools')?.scrollIntoView({block:'nearest'})"
            )
        if name == "review-audio":
            page.evaluate(
                "document.querySelector('.review-audio-player')?.scrollIntoView({block:'center'})"
            )
        if name == "picker":
            page.evaluate(
                "document.querySelector('.asset-grid')?.scrollIntoView({block:'nearest'})"
            )
        r = page.evaluate(
            """()=>({overflow:document.body.scrollWidth-innerWidth, wide:[...document.querySelectorAll('button,input,textarea')].filter(e=>{let r=e.getBoundingClientRect();return r.width&&r.right>innerWidth+1&&r.left>=0&&!e.closest('.scroll-x,.evidence-strip,.preset-strip,.finder-bird-list,.horizontal,.result-scroll')}).map(e=>e.className),clips:[...document.querySelectorAll('button')].filter(e=>e.offsetWidth&&e.scrollWidth>e.offsetWidth+4&&e.scrollHeight>e.offsetHeight+4).map(e=>e.className),images:[...document.images].filter(e=>e.offsetWidth&&e.dataset.wxDefault==="normal"&&e.width===300&&e.height===225).map(e=>e.className)})"""
        )
        r["name"] = name
        if name in ("draft-retry", "draft-read-failure"):
            safe = next(
                profile["safeBottom"]
                for profile in json.loads((fixtures / "profiles.json").read_text())[
                    "profiles"
                ]
                if profile["id"] == k
            )
            selector = (
                ".draft-card-actions button"
                if name == "draft-retry"
                else ".draft-read-error button"
            )
            bounds = page.eval_on_selector_all(
                selector, "els=>els.map(e=>e.getBoundingClientRect().bottom)"
            )
            assert len(bounds) == (2 if name == "draft-retry" else 1)
            r["bottomClearance"] = round(h - safe - max(bounds), 1)
            assert r["bottomClearance"] >= 0, (name, k, r)
        rows.append(r)
        page.screenshot(path=str(d / (name + ".png")))
    (d / "audit.json").write_text(json.dumps(rows, ensure_ascii=False))
    assert len(rows) == len(labels) and len({r["name"] for r in rows}) == len(labels)
    print(
        d.name,
        len(rows),
        [
            (r["name"], r["overflow"], r["wide"][:2], r["clips"][:2])
            for r in rows
            if any(r[p] for p in ("overflow", "wide", "clips", "images"))
        ],
        flush=True,
    )


with sync_playwright() as pw:
    chrome = pw.chromium.launch(
        executable_path=os.getenv("CHROMIUM_PATH"), args=["--disable-dev-shm-usage"]
    )
    page = chrome.new_page()
    for d in sys.argv[1:]:
        audit(root / d)
    chrome.close()
