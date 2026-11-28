"""Build a labelled source-layout matrix, without pretending to emulate phone hardware.

Optional review dependency: Python Playwright. Its browser descriptors are
provenance for browser viewports, not measurements of the WeChat client.
"""
import argparse
import importlib.metadata
import importlib.util
import json
import re
import subprocess
from pathlib import Path


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', required=True)
    args = parser.parse_args()
    root = Path(__file__).resolve().parent.parent
    profiles = json.loads((root / 'docs/testing/map-phone-windows.json').read_text())['profiles']
    profiles = [dict(p, evidence='previous-review-window') for p in profiles]
    version = importlib.metadata.version('playwright')
    package = Path(importlib.util.find_spec('playwright').submodule_search_locations[0]) / 'driver/package'
    # Read the bundled public Node descriptor API. Unlike starting the Python
    # transport merely for metadata, this needs no driver connection/browser.
    descriptors = json.loads(subprocess.check_output([
        'node', '-e', 'process.stdout.write(JSON.stringify(require(process.argv[1]).devices))', str(package)
    ], text=True))
    included = re.compile(r'^(iPhone (?:1[2-8](?:\b|[a-z])|Air|SE \(3rd gen\))|Pixel (?:4a|[5-9]|10)\b|Galaxy (?:S24|A55|Z Fold [67]|Z Flip [67])\b)')
    for name, d in descriptors.items():
        if name.endswith('landscape') or not included.search(name):
            continue
        viewport = d['viewport']
        # Include both orientations. A folded cover is still only a browser
        # descriptor: host support for running this app there remains unknown.
        for orientation in ['portrait', 'landscape']:
            w, h = viewport['width'], viewport['height']
            if orientation == 'landscape':
                w, h = h, w
            key = re.sub(r'[^a-z0-9]+', '-', name.lower()).strip('-')
            profiles.append({'id': f'pw-{key}-{orientation}', 'name': f'{name} browser {orientation}',
                             'width': w, 'height': h, 'dpr': d['deviceScaleFactor'],
                             'evidence': 'browser-descriptor-not-wechat',
                             'source': f'Microsoft Playwright {version} devices; https://playwright.dev/python/docs/emulation#devices'})

    huawei = [
        ('Mate 60', 374, 826), ('Mate 60 Pro', 388, 836), ('Mate 70', 374, 826),
        ('Mate 70 Pro', 376, 810), ('Pura 70', 358, 788), ('Pura 70 Pro', 360, 812),
        ('Mate X5 cover', 346, 802), ('Mate X5 unfolded', 712, 798),
        ('Mate XT one panel', 350, 776), ('Mate XT two panels', 712, 776),
        ('Mate XT three panels', 1108, 776), ('Pura X cover', 326, 326), ('Pura X unfolded', 440, 706),
    ]
    for name, w, h in huawei:
        profiles.append({'id': 'published-huawei-' + re.sub(r'[^a-z0-9]+', '-', name.lower()),
                         'name': f'Huawei {name} published logical size', 'width': w, 'height': h,
                         'dpr': 1, 'evidence': 'published-harmony-vp-not-wechat',
                         'source': 'https://developer.huawei.com/consumer/en/doc/doccenter-ux-design/design-layout-basics-0000001795579413/'})

    # Sample the entire narrow/phone/unfolded envelope and either side of the
    # current layout breakpoints. These are explicitly NOT named phone models.
    widths = [280, 300, 320, 326, 340, 360, 375, 390, 412, 440, 460, 540, 600,
              640, 679, 680, 681, 699, 700, 701, 719, 720, 721, 760, 940, 1080, 1108, 1200]
    heights = [326, 400, 480, 568, 650, 706, 780, 844, 932]
    for w in widths:
        for h in heights:
            profiles.append({'id': f'envelope-{w}-{h}', 'name': f'Synthetic window {w} × {h}',
                             'width': w, 'height': h, 'dpr': 1,
                             'evidence': 'synthetic-window-envelope',
                             'source': 'Window-size stress scenario, including cover/landscape/split windows; no hardware identity'})
    for w, h in [(320, 568), (360, 780), (390, 844), (440, 706), (712, 776), (1108, 776)]:
        for inset in [24, 34]:
            profiles.append({'id': f'inset-{w}-{h}-{inset}', 'name': f'Safe-area stress {w} × {h} + {inset}',
                             'width': w, 'height': h, 'dpr': 1, 'safeBottom': inset,
                             'evidence': 'synthetic-safe-area', 'source': 'Bottom-inset stress scenario, not a hardware measurement'})
    ids = [p['id'] for p in profiles]
    if len(ids) != len(set(ids)):
        raise ValueError('Profile IDs must be unique')
    result = {'asOf': '2026-11-29', 'runtimeVersion': '0.4.24', 'playwrightVersion': version,
              'scope': 'Current map and destinations; iPads excluded. Model browser descriptors span the 2020–2026 review period but are not an exhaustive worldwide SKU inventory.',
              'limits': 'Published hardware pixels, HarmonyOS vp, browser viewport and actual WeChat app window are different evidence. Native SDK, hinges, cameras and WeChat cover-screen availability are not emulated.',
              'profiles': profiles}
    Path(args.output).write_text(json.dumps(result, ensure_ascii=False, indent=2) + '\n')
    counts = {}
    for p in profiles:
        counts[p['evidence']] = counts.get(p['evidence'], 0) + 1
    print(json.dumps({'profiles': len(profiles), 'byEvidence': counts, 'output': args.output}))


if __name__ == '__main__':
    main()
