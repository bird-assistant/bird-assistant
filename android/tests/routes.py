"""Match every mini-program entry to the Android inventory. review.py verifies captures."""
from pathlib import Path
import json, os

android = Path(__file__).resolve().parents[1]
source_root = android.parent / "miniprogram"
mp = Path(os.environ.get("YUJI_MINIPROGRAM",source_root if (source_root / "app.json").exists() else source_root / "miniprogram"))
evidence = Path(os.environ.get("YUJI_ROUTES",android / "evidence/field/routes.md"))
loaders = {"typography", "typography-hand", "typography-brush", "typography-running",
           "typography-cursive", "typography-extra", "paper-art-a", "paper-art-b", "paper-art-c"}

# Entry view used for width and theme comparison, and a related interaction capture.
links = {
    'personal/transfer': ('storage','migration/receiver'),
    'pages/home': ('home','home/picker-412'),
    'pages/journal': ('journal','deck/up-393'),
    'pages/identify': ('identify','recognition/412-evidence'),
    'pages/community': ('chat','swans/393-swim'),
    'pages/profile': ('user','flock/393-profile'),
    'field/hub': ('guide','guide/393-family'),
    'field/picker': ('map','atlas/393-places'),
    'field/social': ('flock','flock/393-contacts'),
    'field/studio': ('user','flock/393-edit'),
    'field/post-edit': ('composePost','revision/393-edit'),
    'field/compare': ('compare','compare-media/393-switched'),
    'field/trip': ('plan','notebook/393-trip'),
    'field/nearby': ('map','field-map/393-list'),
    'field/notes': ('notes','note-media/393-note'),
    'field/backup': ('storage','cloud-shelf/393-saved'),
    'field/cloud-vault': ('vault','reading/393-locations'),
    'field/daily-quiz': ('user','notebook/393-answered'),
    'field/capture-recovery': ('storage','shelf/choose'),
    'field/post-clip': ('composePost','fieldwork/393-send'),
    'field/help': ('help','walk/393-chapters'),
    'field/media-studio': ('media','sent-media/393-parts'),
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
    'journal/storage': ('storage','originals/393-recovery'),
    'journal/repair': ('storage','shelf/scan'),
    'journal/web': ('received','reading/393-web'),
    'calendar-art': ('calendar','windows/393-month'),
    'travel/trip': ('map','field-map/393-answer'),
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
    assert len(set(paths)) == len(paths)
    # The source checkout also declares font and paper resource loaders. These
    # are absent in the compiled 0.4.158 distribution.
    resource_paths = [s for s in paths if s.removesuffix("/index") in loaders]
    if resource_paths:
        assert set(resource_paths)=={name+"/index" for name in loaders}
        for s in resource_paths:
            assert (mp / (s+".ts")).read_text(encoding="utf8").strip()=="Page({});"
            assert (mp / (s+".wxml")).is_file()
        paths = [s for s in paths if s not in resource_paths]
    names = [name.removesuffix("/index") for name in paths]
    assert len(set(names)) == len(names) == 42 and set(names) == set(links)
    rows = {}
    for line in evidence.read_text(encoding="utf8").splitlines():
        if not line.startswith("|") or line.startswith(("|---","|小程序")):
            continue
        key, action, scope = line.strip("|").split("|")
        assert key not in rows and action and scope
        rows[key] = (action, scope)
    assert rows.keys() == links.keys()
    result = {}
    for path, name in zip(paths, names):
        for suffix in [".wxml", ".ts" if resource_paths or (mp / (path+".ts")).is_file() else ".js"]:
            assert (mp / (path+suffix)).is_file(), path+suffix
        entry, focus = links[name]
        result[name] = [entry, focus, *rows[name]]
    return result


if __name__ == "__main__":
    print(len(inventory()), "manifest entries with source, Android handoff and limits")
