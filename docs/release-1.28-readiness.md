# Release 1.28

Version **1.28**, build **14**, tag **v1.28**. Distribution uses a notarized Developer ID ZIP on GitHub and the project website on GitHub Pages.

## Changes

- Restore the chosen Shared, Channel or Generated chapter source independently of the visible Chapters, Summary or Transcript tab when returning to a video in the same Safari tab.
- Restore saved Summary text from the cache and use YouTube's native Transcript control when available. If a saved Shared or Channel source is unavailable, use the configured source order.
- See the [GitHub notes](github-release-1.28.md), [changelog](../CHANGELOG.md) and [App Store draft](app-store-whats-new-1.28.txt).

## Safari retest

- The user verified that the updated signed Debug extension remembered both the chapter source and the selected sidebar tab across Safari browser-tab switches.

## Automated validation

- All 169 JavaScript tests and 60 signed Debug native tests passed. Regression tests cover all nine source and tab combinations, unavailable Shared chapters and one-time Transcript restoration.
- Source checks verified version 1.28 and build 14. The public website sources and root README text match 1.27 apart from version links and labels.
- Native checks used mocked provider responses. The Safari retest used the development account.

## Signed package

- The exported app and extension report **1.28/build 14**, contain arm64 and x86_64 binaries and carry sandbox entitlements. All packaged JavaScript resources and the version 1.28 manifest match source.
- Apple accepted notarization submission `8e525c96-69a5-4c2b-9890-ed45893e66dc`. The extracted ZIP passed strict code-signature, stapler and Gatekeeper checks. Its Applications shortcut targets `/Applications`.
- `Timestamps-and-Summaries-for-YT.zip` SHA-256 is `f46dc65f2cefd3a101ab6026714e8d7fc9a3f15ee8e360b1decedfba73e3b0d8`.
- The ZIP and checksum are retained under `build/release-1.28/artifacts/`. The Apple receipt is in `/private/tmp/yts-release-1.28-20261220/notarization-info.json`.
- The signed Debug extension was restored as Safari's only registered copy after packaging.
