# Release 1.29

Version **1.29**, build **15**, tag **v1.29**. Distribution uses a notarized Developer ID ZIP on GitHub and the project website on GitHub Pages.

## Changes

- Allow one sidebar controller per YouTube watch or live document. Repeated Safari injection can no longer start controllers that compete for the same panel.
- Keep the active sidebar mounted through incidental YouTube changes so tab clicks, scroll position and focus are preserved.
- Preserve the selected chapter source while seeking, generating chapters or switching Safari tabs.
- See the [GitHub notes](github-release-1.29.md), [changelog](../CHANGELOG.md), [sidebar investigation](history/safari-sidebar-input-2026-12-23.md) and [App Store draft](app-store-whats-new-1.29.txt).

## Safari retest

- The live Debug trace confirmed a tab change and a chapter-row click on the affected page after the fix. The user confirmed the normal Debug build worked and completed further testing before requesting this release.
- WebKit fixtures verified one controller across three script worlds and stable Summary selection after repeated injection and a simulated panel update.

## Automated validation

- All 180 JavaScript tests and the signed Debug Xcode suite passed. Coverage includes repeated sidebar initialization, stable panel mounting, chapter clicks and preservation of the chosen chapter source during generation and settings refreshes.
- The Xcode targets and WebExtension manifest report 1.29/build 15. The source comparison verified that the website and root README descriptions match 1.28 exactly. The release labels and links point to 1.29.

## Signed package

- The exported app and extension report **1.29/build 15**, support arm64 and x86_64, and carry sandbox entitlements. Their JavaScript resources and WebExtension manifest match the source build.
- Apple accepted notarization submission `fad0b998-2d88-43f5-8182-6d61439679cb`. The extracted ZIP passed strict code-signature verification, stapler validation and Gatekeeper assessment. Its Applications shortcut targets `/Applications`.
- `Timestamps-and-Summaries-for-YT.zip` SHA-256 is `47e92ea3698088b170904beddcb730ab47b65ddfa30b765b74a997a4da51777d`. The package and checksum are retained under `build/release-1.29/artifacts/`.
- The signed Debug extension was restored as Safari's only registered copy after packaging.

## Publication

- [GitHub release 1.29](https://github.com/Hlbkomer/YouTube-Timestamps-and-Summaries/releases/tag/v1.29) was published on December 23, 2026 at 22:14 CET. The annotated tag points to `5df8210dcdb9196c073804821535b9b96efd306c`.
- The public latest-release ZIP and checksum matched the verified package. The live GitHub README matched the checked source, with the original description and the 1.29 label and release notes link.
- [GitHub Pages deployment](https://github.com/Hlbkomer/YouTube-Timestamps-and-Summaries/actions/runs/51439618394) succeeded. Live Home, Support, Privacy and Terms matched the 1.28 snapshots apart from the release labels and links. The site stylesheet and four legacy redirects were also verified.
