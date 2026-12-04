"""Build licensed Chinese faces with bounded native font packets.

Examples: build-journal-fonts.py NOTO.ttc LONGCANG.ttf
          build-journal-fonts.py --brush MASHANZHENG.ttf
          build-journal-fonts.py --running ZHIMANGXING.ttf
          build-journal-fonts.py --cursive LIUJIENMAOCAO.ttf
          build-journal-fonts.py --catalog-only
Requires fonttools and brotli. OFL files are checked in alongside each package.
"""
import hashlib
import json
import sys
from pathlib import Path
from fontTools import subset
from fontTools.ttLib import TTFont
from journal_font_packages import write_font_package

root = Path(__file__).resolve().parents[1] / 'miniprogram'
font_root = root.parent / 'design/journal-fonts'
FACES = {
    'serif': ('YujiSong', 'typography', 'notofonts/noto-cjk'),
    'hand': ('YujiHand', 'typography-hand', 'google/fonts/tree/main/ofl/longcang'),
    'brush': ('YujiBrush', 'typography-brush', 'google/fonts/tree/main/ofl/mashanzheng'),
    'running': ('YujiRunning', 'typography-running', 'google/fonts/tree/main/ofl/zhimangxing'),
    'cursive': ('YujiCursive', 'typography-cursive', 'google/fonts/tree/main/ofl/liujianmaocao'),
}
common = set(range(0x20, 0x250)) | set(range(0x2000, 0x2070)) | set(range(0x3000, 0x3040)) | set(range(0xFF00, 0xFFF0))
bird_names = set(map(ord, '鸳鸯鹡鸰鹬鸻鸊鷉䴙䴘鹮鸬鹚鵐鹎鹪鹩鸲鹟鹞隼鵟鹱鸥鸫鸺鹠鸮鸨鹈鹕鹭鹤鹆鹇鹛鹊鸦鹰雕鸠鸽鹦鹉鸵鸸鹋鸭鹅雁天鹅鸟燕雀翠'))

def gb(first, last):
    out = set()
    for a in range(first, last + 1):
        for b in range(0xA1, 0xFF):
            try:
                out.add(ord(bytes([a, b]).decode('gb2312')))
            except (UnicodeError, TypeError):
                pass
    return out

args = sys.argv[1:]
if args == ['--catalog-only']:
    builds = []
elif len(args) == 2 and args[0] in ('--brush', '--running', '--cursive'):
    builds = [(args[0][2:], Path(args[1]), None)]
elif len(args) == 2 and not args[0].startswith('--'):
    builds = [('serif', Path(args[0]), 2), ('hand', Path(args[1]), None)]
else:
    raise SystemExit(__doc__)
for key, source, index in builds:
    face, package, location = FACES[key]
    font = TTFont(source, fontNumber=index, recalcTimestamp=False) if index is not None else TTFont(source, recalcTimestamp=False)
    options = subset.Options()
    options.desubroutinize = True
    options.hinting = False
    options.layout_features = ['kern', 'liga']
    options.name_IDs = [0, 1, 2, 4, 6, 13, 14, 16, 17]
    options.name_legacy = False
    options.recalc_timestamp = False
    selection = subset.Subsetter(options=options)
    selection.populate(unicodes=gb(0xA1, 0xF7) | common | bird_names if key == 'serif' else gb(0xB0, 0xD7) | common | bird_names)
    selection.subset(font)
    built = write_font_package(font, font_root / package / 'assets', face, {
        'coverage': 'GB2312' if key == 'serif' else 'GB2312 level 1 plus available bird-name glyphs',
        'fallback': 'Uncovered characters use the system font.',
        'source': 'https://github.com/' + location,
        'sourceSha256': hashlib.sha256(source.read_bytes()).hexdigest(),
    })
    print(face, built['bytes'], 'bytes /', len(built['parts']), 'shards', flush=True)

catalog = {}
for key, (family, package, _) in FACES.items():
    path = font_root / package / 'assets/manifest.json'
    if path.exists():
        manifest = json.loads(path.read_text())
        catalog[key] = {'root': package, 'family': family, 'parts': len(manifest['parts']),
                        'ranges': [[part['first'], part['last']] for part in manifest['parts']]}
p = root / 'services/journal-font-catalog.ts'
functions = p.read_text().split(';\n', 1)[1]
p.write_text('export const journalFontCatalog:Record<string,{root:string;family:string;parts:number;ranges:Array<[number,number]>}>=' + json.dumps(catalog, separators=(',', ':')) + ';\n' + functions)
