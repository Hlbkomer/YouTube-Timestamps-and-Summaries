# Release 1.27

Version **1.27**, build **13**, tag **v1.27**. Distribution uses a notarized Developer ID ZIP on GitHub and the project website on GitHub Pages.

## Changes

- Batch Safari sidebar updates and avoid duplicate video navigations from the YouTube feed.
- Stop repeated passive transcript lookups and preserve on-demand Summary behavior.
- Reuse active generation jobs when polling fails. Preserve newer sign-ins when older generation requests fail. Avoid duplicate text from overlapping ChatGPT and Grok response events.
- See the [GitHub notes](github-release-1.27.md), [changelog](../CHANGELOG.md) and [App Store draft](app-store-whats-new-1.27.txt).

## Safari retest

- The user verified feed and new-tab video loads with the signed Debug extension. A follow-up retest covered playback with the extension off and on, chapter clicks and ordinary seeks. The Safari logs showed no renderer hang or crash during that retest.

## Automated validation

- All 165 JavaScript tests and 60 signed Debug native tests passed. Regression checks cover same-destination feed events, sidebar mutation scheduling, transcript retry, generation polling and provider stream output.
- Source checks verified version 1.27 and build 13. The public website sources and root README text match 1.26 apart from version links and labels.
- Native checks used mocked provider responses. The Safari retest used the development account.

## Signed package

- The exported app and extension report **1.27/build 13**, contain arm64 and x86_64 binaries and carry sandbox entitlements. All packaged JavaScript resources and the version 1.27 manifest match source.
- Apple accepted notarization submission `c0f09956-dd5d-41b1-b97a-1a1a16e0c57f`. The extracted ZIP passed strict signature verification, stapler validation and Gatekeeper assessment. The ZIP contains the app and an Applications shortcut targeting `/Applications`.
- `Timestamps-and-Summaries-for-YT.zip` SHA-256 is `a719b6132d92c4be4070dd2efdf820afc37d83f914e1dc02b1c04264d97ec7c5`.
- The ZIP and checksum are retained under `build/release-1.27/artifacts/`. The Apple receipt is in `/private/tmp/yts-release-1.27-20261220/notarization-info.json`.
- After packaging, the signed Debug extension was restored as Safari's only registered copy.

## Publication

- [GitHub release 1.27](https://github.com/Hlbkomer/YouTube-Timestamps-and-Summaries/releases/tag/v1.27) was published on December 20, 2026 at 00:54 CET. The annotated tag points to `60849928acb7a1b7a48391c437bdf35f07d7c12b`.
- The public latest-release ZIP and uploaded checksum matched the verified package. The public README matched the checked source and retains the 1.26 description.
- [GitHub Pages deployment](https://github.com/Hlbkomer/YouTube-Timestamps-and-Summaries/actions/runs/50556356155) succeeded. The live Home, Support, Privacy and Terms pages matched the 1.26 snapshots apart from release links and labels. The site assets, model catalog and four legacy redirects were also verified.
