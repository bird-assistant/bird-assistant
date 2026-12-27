"""Match every mini-program entry to the Android inventory. review.py verifies captures."""
from pathlib import Path
import json

android = Path(__file__).resolve().parents[1]
mp = android.parent / "miniprogram" / "miniprogram"

# Entry view used for width and theme comparison, and a related interaction capture.
links = {
    'pages/home': ('map','atlas/393-ripple'),
    'pages/journal': ('journal','deck/up-393'),
    'pages/identify': ('identify','recognition/412-evidence'),
    'pages/community': ('chat','swans/393-swim'),
    'pages/profile': ('user','appearance/393-saved'),
    'field/hub': ('chat','discussion/393-feed'),
    'field/picker': ('map','atlas/393-places'),
    'field/social': ('thread','appearance/393-room'),
    'field/studio': ('user','framing/banner'),
    'field/post-edit': ('composePost','discussion/393-compose'),
    'field/compare': ('compare','guide/393-traits'),
    'field/trip': ('plan','notebook/393-trip'),
    'field/nearby': ('map','atlas/393-position'),
    'field/notes': ('notes','notebook/393-share'),
    'field/backup': ('storage','shelf/zip-review'),
    'field/cloud-vault': ('vault','reading/393-locations'),
    'field/daily-quiz': ('user','notebook/393-answered'),
    'field/capture-recovery': ('storage','shelf/choose'),
    'field/post-clip': ('composePost','discussion/393-mixed'),
    'field/help': ('help',None),
    'field/media-studio': ('composePost','framing/border-393'),
    'field/forum-repair': ('storage','discussion/393-repair'),
    'field/sync': ('vault','reading/393-versions'),
    'journal/editor': ('studio','studio/brush-393'),
    'journal/reader': ('readBook','studio/reader'),
    'journal/shared': ('sharedRead',None),
    'journal/collection': ('received','reading/393-online'),
    'journal/received': ('receivedRead','reading/393-toc'),
    'journal/network': ('received','reading/393-people'),
    'journal/discussion': ('composePost','reading/393-post'),
    'journal/library-backup': ('storage','shelf/zip-repeat'),
    'journal/storage': ('storage','continuity/393-storage'),
    'journal/repair': ('storage','shelf/scan'),
    'journal/web': ('received','reading/393-web'),
    'calendar-art': ('calendar','windows/393-month'),
    'travel/trip': ('plan','notebook/393-evidence'),
    'encounter/review': ('encounter','recognition/encounter-412-light'),
    'encounter/repair': ('encounterRepair',None),
    'personal/appearance': ('user','discussion/393-faces'),
    'personal/settings': ('privacy','windows/393-privacy'),
    'portable/transfer': ('journal','reading/393-file'),
}


def inventory():
    config = json.loads((mp / "app.json").read_text(encoding="utf8"))
    paths = config["pages"] + [
        pack["root"] + "/" + page
        for pack in config["subpackages"] for page in pack["pages"]
    ]
    names = [name.removesuffix("/index") for name in paths]
    assert len(set(names)) == len(names) == 41 and set(names) == set(links)
    rows = {}
    for line in (android / "evidence/field/routes.md").read_text(encoding="utf8").splitlines():
        if not line.startswith("|") or line.startswith(("|---","|小程序")):
            continue
        key, action, scope = line.strip("|").split("|")
        assert key not in rows and action and scope
        rows[key] = (action, scope)
    assert rows.keys() == links.keys()
    result = {}
    for path, name in zip(paths, names):
        for suffix in [".wxml", ".ts"]:
            assert (mp / (path+suffix)).is_file(), path+suffix
        entry, focus = links[name]
        result[name] = [entry, focus, *rows[name]]
    return result


if __name__ == "__main__":
    print(len(inventory()), "manifest entries with source, Android handoff and limits")
