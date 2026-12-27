"""Offline 0.5.14/15 visual review. Run field.py on both revisions and field_map.py on 0.5.15."""
import argparse
import base64
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
from pathlib import Path
import subprocess
from review import names, sizes
from routes import android, inventory

actions = {
    'list': '本区域鸟讯', 'record': '观察详情', 'bird': '物种资料', 'places': '出现位置',
    'related': '关联鸟讯', 'search': '找鸟', 'found': '五种鸟的地点', 'filtered': '筛选结果',
    'detail': '地点详情', 'fold': '收起面板', 'insight': '观鸟线索', 'habitat': '生境与月份',
    'advice': '推荐地点', 'trip': '出行顾问', 'keyboard': '输入区域缩小', 'answer': '行程建议',
    'nearby': '附近鸟讯'
}
windows = {393: '393 × 890 · 浅色', 320: '320 × 568 · 深色', 812: '812 × 375 · 浅色', 680: '680 × 791 · 深色'}


def build(previous, current, output, cache):
    cache.mkdir(parents=True, exist_ok=True)
    files = {}
    for tag, root in [('14', previous), ('15', current)]:
        for name in names:
            for width in sizes:
                for mode in ('light', 'dark'):
                    key = f'{width}-{mode}-{name}'
                    files[f'{tag}-{key}'] = root / (key + '.png')
    for width in windows:
        for step in actions:
            key = f'{width}-{step}'
            files[key] = current.parent / 'field-map' / (key + '.png')
    missing = [p for p in files.values() if not p.is_file()]
    if missing:
        raise FileNotFoundError(f'{len(missing)} missing captures, first {missing[0]}')
    # Reuse identical PNGs across releases. Store only one encoded copy in the viewer.
    by_digest = {}
    sources = {}
    keys = {}
    for name, path in files.items():
        digest = hashlib.sha256(path.read_bytes()).hexdigest()
        keys[name] = by_digest.setdefault(digest, len(by_digest))
        sources[digest] = path

    def encode(digest):
        target = cache / (digest + '.webp')
        if not target.exists():
            src = sources[digest]
            subprocess.run(['magick', str(src), '-strip', '-quality', '83',
                            '-define', 'webp:method=2', str(target)], check=True)
        data = target.read_bytes()
        assert data[8:12] == b'WEBP'
        return base64.b64encode(data).decode()

    with ThreadPoolExecutor(max_workers=3) as workers:
        images = list(workers.map(encode, by_digest))
    catalog = dict(names=names, sizes=sizes, routes=inventory(), actions=actions,
                   windows=list(windows.items()), keys=keys, images=images)
    template = (android / 'tests/field_review.html').read_text(encoding='utf8')
    serialized = json.dumps(catalog, separators=(',', ':')).replace('<', r'\u003c')
    output.write_text(template.replace('/*CAPTURES*/null', serialized), encoding='utf8')
    print(len(files), 'captures,', len(images), 'distinct frames,', output.stat().st_size, 'bytes')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ('previous', 'current', 'output', 'cache'):
        parser.add_argument(name, type=Path)
    build(**vars(parser.parse_args()))
