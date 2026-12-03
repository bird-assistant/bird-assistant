# Bundled journal artwork

Delivery copies of the 2 December 2026 reviewed generated masters, recorded in `docs/ART-COLLECTION-2026-12-02.md`. Each paper has its own portrait, square and landscape composition; corners are baked into the paper image. Badge artwork has transparent outer corners and varied bird families.

The repository connector writes UTF-8 text, so delivery bytes use base64 transport here. `npm run setup` checks SHA-256 and byte length before materializing any of the 70 immutable assets. The generated JPEG/PNG directories are ignored by Git and rebuilt offline. Do not edit a generated directory and expect the edit to become versioned artwork.

Runtime paper originals are split across paper-art-a/b/c. Small previews stay with the editor. A selected preset is copied to an owned immutable local file, which joins the existing journal original-media/backup lifecycle. Badges live in the already-loaded field package and retain the existing achievement identifiers.

Masters were not downsampled into one generic image and stretched between ratios. Delivery encoding/resizing preserves the separate compositions; app assets intentionally omit the huge review masters.
