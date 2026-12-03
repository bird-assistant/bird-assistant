"""Build packable, bounded OpenType shards; no font transfer exceeds one UI bridge packet."""
import hashlib
import io
import json
from pathlib import Path
import brotli
from fontTools import subset
from fontTools.ttLib import TTFont

MAX_DECODED = 480 * 1024

def write_font_package(font, base, family, metadata):
    base = Path(base)
    base.mkdir(parents=True, exist_ok=True)
    source = io.BytesIO()
    font.flavor = None
    font.recalcTimestamp = False
    font.save(source)
    source_bytes = source.getvalue()
    glyphs = sorted(font.getBestCmap())
    encoded = []

    def pack(points):
        part = TTFont(io.BytesIO(source_bytes), recalcTimestamp=False)
        options = subset.Options()
        options.hinting = False
        options.layout_features = ['kern', 'liga']
        options.recalc_timestamp = False
        selection = subset.Subsetter(options=options)
        selection.populate(unicodes=points)
        selection.subset(part)
        alias = family + 'S' + str(len(encoded))
        for name_id in [1, 3, 4, 6, 16]:
            part['name'].setName(alias, name_id, 3, 1, 0x409)
        if 'CFF ' in part:
            cff = part['CFF '].cff
            cff.fontNames = [alias]
            cff.topDictIndex[0].FamilyName = alias
            cff.topDictIndex[0].FullName = alias
        out = io.BytesIO()
        part.save(out)
        raw = out.getvalue()
        if len(raw) > MAX_DECODED and len(points) > 1:
            half = len(points) // 2
            pack(points[:half])
            pack(points[half:])
            return
        data = brotli.compress(raw, quality=9)
        encoded.append((raw, data, alias, points))

    for start in range(0, len(glyphs), 512):
        pack(glyphs[start:start + 512])
    # Make the whole generation reviewable before removing the previous disposable payload.
    for old in base.glob('*.br'):
        old.unlink()
    parts = []
    for i, (raw, data, alias, points) in enumerate(encoded):
        filename = family.lower() + '.part-' + str(i).zfill(2) + '.br'
        (base / filename).write_bytes(data)
        parts.append({'asset': filename, 'family': alias, 'bytes': len(data),
                      'sha256': hashlib.sha256(data).hexdigest(),
                      'decodedBytes': len(raw), 'decodedSha256': hashlib.sha256(raw).hexdigest(),
                      'glyphs': len(points), 'first': points[0], 'last': points[-1]})
    manifest = {**metadata, 'version': 2, 'family': family, 'compression': 'br',
                'format': 'opentype' if source_bytes[:4] == b'OTTO' else 'truetype',
                'glyphs': len(glyphs), 'bytes': sum(p['bytes'] for p in parts),
                'maxDecodedBytes': MAX_DECODED, 'parts': parts}
    for key in ['asset', 'sha256', 'decodedBytes', 'decodedSha256']:
        manifest.pop(key, None)
    (base / 'manifest.json').write_text(json.dumps(manifest, indent=2) + '\n')
    if sum(p.stat().st_size for p in base.iterdir() if p.is_file()) >= 2 * 1024 * 1024:
        raise ValueError(f'{family} exceeds 2 MiB')
    return manifest
