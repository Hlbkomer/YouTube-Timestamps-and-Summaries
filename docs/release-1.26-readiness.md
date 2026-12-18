# Release 1.26

Version **1.26**, build **12**, tag **v1.26**. Distribution uses a notarized Developer ID ZIP on GitHub and the project website on GitHub Pages.

## Changes

- The **Generate automatically** switch sits next to the Summary model picker. It defaults to on. Turn it off to generate summaries on demand by selecting **Summary** or **Generate summary**.
- Gemini Helium (`gemini-helium`) is the default for Gemini Chapters and Summary with explicit low thinking. Older catalog snapshots cannot override the built-in choices.
- Copied Channel, Shared and Generated chapters carry the same app attribution.
- See the [GitHub notes](github-release-1.26.md), [changelog](../CHANGELOG.md) and [App Store draft](app-store-whats-new-1.26.txt).

## Validation

- 159 JavaScript tests and 59 signed Debug native tests passed. The suite covered automatic and on-demand summary routing, Helium request parameters and the copied chapter attribution.
- A WebKit layout check confirmed the switch and picker fit on one row at the companion window's width. The user approved the updated layout before release preparation.
- Live provider smoke flags were disabled. This run used the existing development account. Fresh installations on a separate account and live Helium generation were outside the validation run.
- Public website descriptions and the root README wording were checked against the previous commit. The website release variable and README release links refer to 1.26.

## Signed package

- The exported app and extension report **1.26/build 12**, contain arm64 and x86_64 binaries and carry sandbox entitlements. The packaged WebExtension manifest reports **1.26**. The packaged settings and chapter scripts match source.
- Apple accepted notarization submission `0c72dfe6-bd10-40af-bbf2-3c674cc81a90`. The final ZIP passed strict signature verification, stapler validation and Gatekeeper assessment after extraction. Its Applications shortcut targets `/Applications`.
- `Timestamps-and-Summaries-for-YT.zip` SHA-256 is `31489a046c2e8ec8c1121468888221bc7475ccf029eb325ffc3ed97eac44fc4e`.
- The ZIP and checksum are retained under `build/release-1.26/artifacts/`. The Apple receipt is in `/private/tmp/yts-release-1.26-20261218/notarization-info.json`.
- After packaging, the signed Debug host was rebuilt and verified as the only registered copy of the Safari extension.

## Publication

- [GitHub release 1.26](https://github.com/Hlbkomer/YouTube-Timestamps-and-Summaries/releases/tag/v1.26) was published on December 18, 2026 at 20:29 CET with the notarized ZIP and `SHA256SUMS`. The annotated tag points to `f185498d3207e1cdaa069f60fa61dd27ba700072`.
- The public latest-release download matched the verified SHA-256. Its host and extension report **1.26/build 12**, the manifest reports **1.26**, and the Applications shortcut targets `/Applications`.
- [GitHub Pages deployment](https://github.com/Hlbkomer/YouTube-Timestamps-and-Summaries/actions/runs/50371892927) succeeded. The live Home, Support, Privacy and Terms pages matched the previous deployment after substituting only the release version links and labels. The README description, site assets and four legacy redirects were verified. The published model catalog matched the release source.
