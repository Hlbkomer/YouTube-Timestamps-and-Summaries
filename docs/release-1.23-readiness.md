# Release 1.23

Version: 1.23. Build: 9. Tag: v1.23.

The user tested the signed Debug app and approved GitHub publication and website updates on November 29, 2026. App Store upload and submission remain outside this release.

The release includes the current OpenAI/Gemini catalog, explicit low thinking, Hydrogen as the Gemini default, and the fix for YouTube's modern transcript rows. Existing valid choices remain authoritative; unsupported choices use the existing generic fallback. No model-specific settings migration or replacement mapping was added.

Home and Support share the release version from `docs/_config.yml`. Home, Support, Privacy and Terms retain the existing shared layout. The legacy root URLs remain redirects to the project website. Public copy stays short, with no redesign or new marketing sections.

Validation and publication evidence will be recorded below. User testing covers the local Debug app; a clean-account Release installation and every provider/model combination have not been independently exercised in this release run.

## Automated checks

- 122 JavaScript checks passed.
- 45 signed Debug native test cases passed across 49 runs.
- App, extension, and test target versions are 1.23 (9); the WebExtension manifest is 1.23.
- Project/Info property lists, JSON, whitespace, public-page source links, shared layout, and image sources passed validation.
- No high-confidence API key, GitHub token, or private-key patterns were found in tracked source/documentation.
- Generated legacy redirect files match the root-site repository exactly; no changes are required there.
- The first Developer ID archive compiled successfully, but export into Documents acquired `com.apple.FinderInfo` and failed strict signature verification. Final packaging was moved to `/private/tmp/yts-release-1.23-20261129` to avoid cloud-folder metadata.

## Final package

- Developer ID Release archive/export passed for arm64 and x86_64.
- Apple notarization accepted submission `abba85b8-6f9b-4bd5-a8ee-d430116a334c`.
- Stapling, stapler validation, strict code-signature verification, and Gatekeeper assessment passed for both the exported app and the app extracted from the final ZIP.
- The ZIP contains host 1.23 (9), extension 1.23 (9), manifest 1.23, and an Applications shortcut targeting `/Applications`.
- SHA-256: `d8ae9e8b0a6e979b8c2901200609cb69687a59da52f1372b48aec60785404b0e`.
- Final artifact: `build/release-1.23/artifacts/Timestamps-and-Summaries-for-YT.zip`. The identical upload copy remains in `/private/tmp/yts-release-1.23-20261129/artifacts/`.
- Release host locations were unregistered before returning to Debug testing. The invalid Documents export was removed. No Release host was launched.
- App Store drafts and the unrelated benchmark newline edit are excluded from the release commit.

## Publication

Published [GitHub release 1.23](https://github.com/Hlbkomer/YouTube-Timestamps-and-Summaries/releases/tag/v1.23) from annotated tag `v1.23`, source commit `7e6e4e0b2a14f5707e82c5e62e9445cf346a6dfb`. The release is public, marked latest, and includes the notarized ZIP plus `SHA256SUMS`. The uploaded ZIP was downloaded again and its SHA-256 and embedded version matched the original. The stable latest-release download URL returned the current package.

The release tag and package were published before pushing the new model catalog and website to `main`. No App Store upload or submission was made.

GitHub Pages deployed the release commit successfully. Live HTTP verification passed for Home, Support, Privacy, Terms, all navigation links, canonical URLs, image/style assets, current 1.23 version labels, release-note/download links, and the four legacy root-site redirects. The root-site repository already matches generated redirects and required no commit. No website redesign was made.
