# Release 1.25

Version **1.25**, build **11**, tag **v1.25**. The GitHub Developer ID package and GitHub Pages site are the distribution targets for this release. The App Store copy is a separate submission draft.

## Changes

- Shared chapters come first by default, followed by Channel and Generated. Each of the three Chapters settings controls both initial source selection and the footer order.
- A ready transcript can go straight to generation with an unknown video duration. A known duration is used to validate the model's timestamps. Invalid chapter rows remain visible as errors.
- The app and extension share validated model metadata and refresh it from the public catalog. Gemini key setup checks model access through metadata. Cloud generation records the provider-reported model and other diagnostics when available.
- See the [GitHub release notes](github-release-1.25.md), [changelog](../CHANGELOG.md) and [App Store draft](app-store-whats-new-1.25.txt).

## Validation

- 156 JavaScript checks and 59 signed Debug native tests passed with no failures. Live provider smoke flags were disabled for the automated run.
- Before release packaging, the user reported successful testing across several videos and models. This release run did not independently test every account/model combination or a fresh Safari installation on a separate account.
- The Xcode project and WebExtension manifest target 1.25, with native build 11. Public website labels use the shared release version.

## Signed package

- The Developer ID archive contains arm64 and x86_64 builds. The exported app and extension report **1.25/build 11**. The packaged WebExtension manifest reports **1.25**, and the packaged chapter scripts match source.
- Apple accepted notarization submission `784e7dd4-7edb-4646-bb92-bb0f97dac39d`. The final ZIP passed strict signature verification, stapler validation and Gatekeeper assessment after extraction. Its Applications shortcut targets `/Applications`.
- `Timestamps-and-Summaries-for-YT.zip` SHA-256 is `b002a2494634d6925292b0053a183d812f14e2cda8f9fc77e585f4ed32f96b65`.
- The ZIP and checksum are retained under `build/release-1.25/artifacts/`. The Apple receipt is in `/private/tmp/yts-release-1.25-20261202/notarization-info.json`.
- The signed Debug host was re-registered after packaging. `pluginkit` confirmed a single registered Safari extension from the normal Debug build path.

## Publication

- [GitHub release 1.25](https://github.com/Hlbkomer/YouTube-Timestamps-and-Summaries/releases/tag/v1.25) was published on December 2, 2026 at 12:25 CET with the notarized ZIP and `SHA256SUMS`. The annotated tag points to `c738de30982e8dfde88eb17ed5b372277141fd08`.
- The unauthenticated latest-release download matched the verified SHA-256. Its host and extension report **1.25/build 11** and the Applications shortcut targets `/Applications`.
- [GitHub Pages deployment](https://github.com/Hlbkomer/YouTube-Timestamps-and-Summaries/actions/runs/46871027150) succeeded for the release commit. The live Home, Support, Privacy and Terms pages, navigation, canonical URLs, stylesheet and images passed checks. The versioned release link, stable download link, public model catalog and four legacy redirects were verified.
