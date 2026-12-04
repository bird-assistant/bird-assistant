"""Build content-addressed server assets and check the miniprogram download index."""
import argparse
import base64
import hashlib
import io
import json
import subprocess
from pathlib import Path
from zipfile import ZipFile, ZipInfo


def sha(data):
    return hashlib.sha256(data).hexdigest()


def archive_entry(name):
    entry = ZipInfo(name)
    entry.create_system = 3
    return entry


def assets(root):
    art = root / 'design/bundled-art'
    for item in json.loads((art / 'manifest.json').read_text())['assets']:
        if item['path'].startswith('miniprogram/paper-art-'):
            data = base64.b64decode((art / item['source']).read_bytes().strip(), validate=True)
            if len(data) != item['bytes'] or sha(data) != item['sha256']:
                raise ValueError(item['source'])
            yield Path(item['path']).name, data
    for face in sorted((root / 'design/journal-fonts').iterdir()):
        manifest = face / 'assets/manifest.json'
        buffer = io.BytesIO()
        with ZipFile(buffer, 'w') as archive:
            for part in json.loads(manifest.read_text())['parts']:
                data = (manifest.parent / part['asset']).read_bytes()
                if len(data) != part['bytes'] or sha(data) != part['sha256']:
                    raise ValueError(part['asset'])
                archive.writestr(archive_entry(part['asset']), data)
            license_file, = face.rglob('*.txt')
            archive.writestr(archive_entry('OFL.txt'), license_file.read_bytes())
            archive.writestr(archive_entry('manifest.json'), manifest.read_bytes())
        yield face.name + '.zip', buffer.getvalue()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path)
    parser.add_argument('--update-index', action='store_true')
    args = parser.parse_args()
    root = Path(__file__).resolve().parents[1]
    args.output.mkdir(parents=True, exist_ok=True)
    index = {}
    for name, data in assets(root):
        digest = sha(data)
        index[name] = [len(data), digest]
        (args.output / (digest + '-' + name)).write_bytes(data)
    content = 'export const journalAssets: Record<string, [number, string]> = ' + json.dumps(index, indent=2, sort_keys=True) + ';\n'
    content += 'export const journalFontFiles: Record<string, [number, string][]> = {\n'
    for folder in sorted((root / 'design/journal-fonts').iterdir()):
        manifest = json.loads((folder / 'assets/manifest.json').read_text())
        rows = ',\n    '.join(json.dumps([part['decodedBytes'], part['decodedSha256']]) for part in manifest['parts'])
        content += f'  "{folder.name}": [\n    {rows}\n  ],\n'
    content += '};\n'
    dest = root / 'miniprogram/services/journal-assets-index.ts'
    if args.update_index:
        dest.write_text(content)
    elif dest.read_text() != content:
        raise SystemExit('Journal asset index differs. Rebuild with --update-index.')
    subprocess.run(['node', str(root / 'scripts/export-journal-font-files.mjs'), str(args.output)], check=True)
    print(f'{len(index)} verified assets ready in {args.output}')


if __name__ == '__main__':
    main()
