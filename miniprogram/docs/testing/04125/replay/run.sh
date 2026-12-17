#!/usr/bin/env bash
set -eu
here=$(cd "$(dirname "$0")" && pwd)
cd "$here/../../../.."
out="$PWD/.test-output/04125"
mkdir -p "$out"
if [ "$#" -eq 0 ]; then set -- short review compact tablet narrow se island android tall fold; fi
for profile in "$@"; do
    node "$here/make-replay.cjs" "$profile" > "$out/labels.log"
    for theme in light dark; do
        BIRD_LAYOUT_IMAGE_DEFAULTS=1 BIRD_LAYOUT_CAPSULE=1 BIRD_LAYOUT_ISOLATED_COMPONENT=1 \
        BIRD_LAYOUT_FONTS_READY=1 BIRD_LAYOUT_PROFILES="$out/active.json" \
        BIRD_LAYOUT_THEME=$theme BIRD_LAYOUT_SYSTEM_THEME=$theme \
        BIRD_ACTION_REPLAY="$out/replay.json" BIRD_LAYOUT_OUT="$out/$profile-$theme" \
        node scripts/review-phone-layouts.mjs --delivery-0498 > "$out/$theme.log"
    done
    python "$here/audit.py" "$profile-light" "$profile-dark"
    if [ "$profile" = review ]; then python "$here/controls.py"; fi
done
