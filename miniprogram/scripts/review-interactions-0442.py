"""Check source-projection geometry; never emulate WeChat map/camera/touch hardware."""
import argparse
import asyncio
import json
from pathlib import Path

from playwright.async_api import async_playwright


async def main(args):
    jobs = []
    for name in ("light", "dark", "map-light", "map-dark"):
        directory = Path(args.directory) / ("layout0442-" + name)
        manifest = directory / ("map-review-manifest.json" if name.startswith("map-") else "personal-review-manifest.json")
        jobs.extend((directory, name, row) for row in json.loads(manifest.read_text()))
    queue = asyncio.Queue()
    for job in jobs:
        queue.put_nowait(job)
    results = []
    async with async_playwright() as playwright:
        browser = await playwright.chromium.launch(executable_path=args.browser, args=["--no-sandbox", "--allow-file-access-from-files"])

        async def worker():
            page = await browser.new_page(reduced_motion="reduce")
            while not queue.empty():
                directory, name, row = queue.get_nowait()
                width, height = row["width"], row["height"]
                theme = "dark" if name.endswith("dark") else "light"
                # A manual choice must survive an opposite system media preference.
                await page.emulate_media(color_scheme="light" if theme == "dark" else "dark")
                await page.set_viewport_size({"width": width, "height": height})
                await page.goto((directory / row["filename"]).as_uri())
                await page.evaluate("document.fonts.ready")
                metrics = await page.evaluate("""() => {
                  const box=e=>{if(!e)return null;const b=e.getBoundingClientRect();return {x:b.x,y:b.y,w:b.width,h:b.height,right:b.right,bottom:b.bottom}};
                  const one=s=>box(document.querySelector(s));
                  const pill=document.querySelector('.latest-messages'),rail=document.querySelector('.message-scroll-area');
                  return {overflow:document.documentElement.scrollWidth,theme:getComputedStyle(document.body).backgroundColor,field:one('.field'),tab:one('.tab-shell'),dock:one('.map-dock,.record-sheet'),heading:one('.sheet-header'),messages:one('.message-scroll-window'),composer:one('.chat-dock'),pill:box(pill),railBackground:rail?getComputedStyle(rail).backgroundColor:null,close:[...document.querySelectorAll('.ui-close')].map(e=>({box:box(e),radius:getComputedStyle(e).borderRadius})),unresolved:document.body.innerText.includes('{{')};
                }""")
                failures = []
                if metrics["overflow"] > width + 1:
                    failures.append("horizontal overflow")
                if metrics["unresolved"]:
                    failures.append("unresolved expression")
                if metrics["theme"] not in (["rgb(16, 30, 25)"] if theme == "dark" else ["rgb(250, 251, 245)", "rgb(255, 255, 255)"]):
                    failures.append("manual theme lost to system media preference")
                field, tab, dock = (metrics[key] for key in ("field", "tab", "dock"))
                if field and tab and field["bottom"] > tab["y"] + 1:
                    failures.append("map frame enters tab bar")
                if dock and field and dock["bottom"] > field["bottom"] + 1:
                    failures.append("sheet extends below frame")
                if dock and metrics["heading"] and metrics["heading"]["bottom"] > dock["bottom"] + 1:
                    failures.append("collapsed sheet header clipped")
                for close in metrics["close"]:
                    if abs(close["box"]["w"] - close["box"]["h"]) > 1 or close["radius"] != "50%":
                        failures.append("inconsistent close circle")
                if metrics["pill"]:
                    if metrics["railBackground"] != "rgba(0, 0, 0, 0)":
                        failures.append("latest-message rail is opaque")
                    if metrics["pill"]["w"] >= metrics["messages"]["w"] - 8:
                        failures.append("latest-message button stretches across conversation")
                messages, composer = metrics["messages"], metrics["composer"]
                if messages and composer and messages["bottom"] > composer["y"] + 1:
                    failures.append("conversation overlaps composer")
                if field and width < 700 and dock:
                    gap = await page.evaluate("""() => {const sheet=document.querySelector('.map-dock,.record-sheet');sheet.style.transform='translateY(-25px)';const style=getComputedStyle(sheet,'::after');return {height:parseFloat(style.height),background:style.backgroundColor};}""")
                    if gap["height"] < 25 or gap["background"] != ("rgb(24, 41, 35)" if theme == "dark" else "rgb(255, 255, 255)"):
                        failures.append("drag exposes map below sheet")
                results.append({"group": name, "state": row["state"], "profile": row["id"], "window": [width, height], "failures": sorted(set(failures)), "metrics": metrics})
            await page.close()

        await asyncio.gather(*(worker() for _ in range(3)))
        await browser.close()
    report = {"cases": len(results), "failures": [r for r in results if r["failures"]], "results": results}
    Path(args.output).write_text(json.dumps(report, ensure_ascii=False, indent=2))
    print(json.dumps({"cases": len(results), "failures": len(report["failures"]), "first": report["failures"][:3]}, ensure_ascii=False))
    if report["failures"]:
        raise SystemExit(1)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory")
    parser.add_argument("--browser", required=True)
    parser.add_argument("--output", required=True)
    asyncio.run(main(parser.parse_args()))
