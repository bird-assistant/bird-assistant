"""Render the current visual review after npm run verify; keep compilation idle."""
from pathlib import Path
import argparse, hashlib, json, os, subprocess

parser = argparse.ArgumentParser()
parser.add_argument('--out', required=True)
args = parser.parse_args()
root = Path(__file__).resolve().parent.parent
out = Path(args.out).resolve()
config = json.loads((root / 'docs/testing/visual-0.4.106.json').read_text())
prior = json.loads((root / 'docs/design/review-0.4.104/evidence/routes.json').read_text())
states = list(dict.fromkeys(config['states'] + [v['state'] for v in prior['rows']]))

def compiled_hash():
    files = sorted((root / '.test-build').rglob('*.js'))
    if not files:
        raise RuntimeError('Run npm run verify before rendering.')
    digest = hashlib.sha256()
    for path in files:
        digest.update(str(path.relative_to(root)).encode())
        digest.update(path.read_bytes())
    return digest.hexdigest()

snapshot = compiled_hash()
for profile in config['profiles']:
    dest = out / profile['id']
    dest.mkdir(parents=True, exist_ok=True)
    single = dest / 'profile.json'
    single.write_text(json.dumps({'profiles': [profile]}))
    for theme in ['light', 'dark']:
        case = dest / theme
        case.mkdir(exist_ok=True)
        env = {**os.environ, 'BIRD_LAYOUT_PROFILES': str(single),
               'BIRD_LAYOUT_STATES': ','.join(states), 'BIRD_LAYOUT_THEME': theme,
               'BIRD_LAYOUT_OUT': str(case / 'html'),
               'BIRD_REVIEW_HTML': str(case / 'html'), 'BIRD_REVIEW_OUT': str(case / 'audit'),
               'BIRD_REVIEW_CAPTURE': '1', 'BIRD_REVIEW_CAPTURE_ALL': '1',
               'BIRD_REVIEW_SCROLL_CAPTURE': '1', 'BIRD_REVIEW_WORKERS': '2'}
        for command in [['node', 'scripts/review-phone-layouts.mjs', '--delivery-0498'],
                        ['node', 'scripts/review-round-04101.mjs']]:
            run = subprocess.run(command, cwd=root, env=env, capture_output=True, text=True)
            (case / (Path(command[1]).name + '.log')).write_text(run.stdout + run.stderr)
            if run.returncode:
                raise RuntimeError(run.stderr[-2500:])
        if compiled_hash() != snapshot:
            raise RuntimeError('Compiled source changed during review. Repeat from an isolated snapshot.')
        print(profile['id'], theme, flush=True)
