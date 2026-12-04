# Bundled journal artwork

Delivery copies of the 2 December 2026 reviewed generated masters, recorded in `docs/ART-COLLECTION-2026-12-02.md`. Each paper has its own portrait, square and landscape composition; corners are baked into the paper image. Badge artwork has transparent outer corners and varied bird families.

The source images use base64 transport. `npm run setup` verifies the SHA-256 and length and prepares the bundled previews, badges and calendar artwork. Edit the source files to update artwork.

From the repository root, run `python3 miniprogram/scripts/build-journal-server-assets.py /tmp/journal-release` to build and verify 30 paper originals and five licensed font archives. Use `--update-index` when changing sources. Deploy the resulting files to `/srv/bird-journal-assets/v1/` before distributing the matching client. Keep previously published hashes available to installed clients. Caddy serves these public files under `/journal-assets/v1/` on the existing business API download domain.

The editor bundles small paper previews. Downloaded paper originals use the existing `journal-presets-v1` paths referenced by saved documents and backups. The build also emits 48 content-addressed TTF/OTF files and five licenses. Publish those alongside the legacy archives. On entering the editor, the client reuses existing font files and fetches missing files directly over HTTPS. Downloaded files are verified and cached when local space permits. The same URLs support native font registration with the font MIME type and CORS enabled.

Masters were not downsampled into one generic image and stretched between ratios. Delivery encoding/resizing preserves the separate compositions; app assets intentionally omit the huge review masters.
