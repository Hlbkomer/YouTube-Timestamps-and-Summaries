# Release 1.24

Version **1.24**, build **10**, tag **v1.24**. On November 29, 2026, the user explicitly requested GitHub publication, the updated download package and website deployment. App Store export/upload/submission remains deferred.

GitHub release 1.24 and its website update are published and verified. The accepted Apple receipt, checksum and deployment evidence are recorded below. No model settings migration or new provider account authorization is included.

## Previous public baseline

- Before this release, GitHub latest was [1.23/build 9](https://github.com/Hlbkomer/YouTube-Timestamps-and-Summaries/releases/tag/v1.23), published November 29, 2026 at `10:45:02Z`. GitHub was checked again during this documentation audit.
- Pre-release remote `main`: [`2e4b7db`](https://github.com/Hlbkomer/YouTube-Timestamps-and-Summaries/commit/2e4b7db082248243229481669db858b4f9182d68), “Keep the OpenAI catalog to Sol 6.2, Terra, and Luna,” committed at `2026-11-29T11:17:51Z`.
- App Store baseline last checked November 29: [1.0.4, free](https://apps.apple.com/us/app/timestamps-summaries-for-yt/id6763356148?mt=12), with release timestamp `2026-05-11T11:47:27Z`. Its proposed changelog is cumulative.
- The [Shared chapter repository](https://github.com/Hlbkomer/YouTube-Shared-Chapters) is separately public. The user confirmed its initial example works. Bot completion/backfill is owned by the user and is not established by the app tests.

The app/extension/test configurations and manifest report **1.24/build 10**. README and website release labels are prepared for 1.24 and are pushed only after its verified package/tag is public. Existing website layout and assets are retained.

## Release scope

- Channel chapters, Shared chapters and Generated chapters, with GitHub library reuse before generation. Comment scanning is removed.
- The existing Codex device-code connection and backend, using the app's own request identity. The official plan-usage preview is parked.
- One chapter system instruction and prompt for ChatGPT, Grok and Gemini, with the previous ChatGPT/Grok wording.
- One parser that preserves model times and checks valid clocks, nonempty titles and actual video duration. Invalid returned lines are visible errors; no successful partial chapter list is saved. There is no cue matching, snapping, chapter-count/title-length limit, sorting or duplicate removal.
- Video duration routed to every Chapters provider; unavailable duration stops before a provider generation request. Summaries remain independent.
- Existing Grok callback cancellation, shared-source lookup and catalog-cache fixes.
- Models, defaults, low thinking and cost ordering are unchanged. There are no model/version settings migrations or retired-ID replacement mappings.

The full [generation workflow](generation-workflow.md) includes the exact shared prompt and examples. Provider details are in [ChatGPT/Codex](chatgpt-integration.md), [Grok](grok-integration.md), [Gemini](gemini-integration.md) and [the model catalog](model-catalog.md).

## Preserved preview and commit scope

The official ChatGPT preview is preserved on local branch `codex/chatgpt-plan-integration-preview`, commit `4e20be6ae375450c7aea96c5c138a57dbb80b6e7`. It failed live authorization for the selected workspace/plan and is not active. Its credential namespace remains untouched by Codex. Do not merge the whole checkpoint over newer work without reviewing its unrelated candidate files.

The release excludes the unrelated newline edit in `test-results/apple-video-analysis/2026-07-26-shared-map-v1/outputs/01-movie-review-b_W0z6hZlrI/02-separate-chapters.txt`. Local build output, the ignored data-repository checkout and credentials are excluded. App Store files remain documentation drafts only; no Apple upload or submission is included.

## Prepared documents and artifacts

- [Changelog](../CHANGELOG.md), [GitHub release notes](github-release-1.24.md) and [App Store What's New](app-store-whats-new-1.24.txt).
- [App Store copy/privacy worksheet](../APP_STORE_CONNECT_COPY.md) and [preparation checklist](../APP_STORE_PREP.md).
- README and website/support/privacy/terms release sources. Live deployment evidence is recorded below.
- `build/release-prep-1.24/`: paste-ready metadata, length counts, GitHub notes and future App Store export settings. These are not release packages.

The historical 1.2/build 8 App Store installer is superseded and must not be uploaded as this candidate. Final screenshots, private reviewer contacts, content-rights/compliance answers and App Privacy selections remain owner inputs.

## Validation evidence

Final preflight passed **135 JavaScript checks** and **57 signed Debug native cases**, with zero failures. Live provider smoke flags were explicitly removed from the test environment. The app was not manually launched or driven through Safari during the release run.

- `/tmp/yt-release-1.24-final-js.log`
- `/tmp/yt-release-1.24-final-native.log`
- `/tmp/yt-release-1.24-final-native-summary.json`
- `/tmp/yt-release-1.24-packaging.log`

Versions, property lists, entitlements, local documentation/image targets, website assets and whitespace were checked. Changed/new source and documentation passed high-confidence credential-pattern scanning. The generated legacy root-site HTML, README and Google verification file match the separate repository exactly, so it requires no change.

Coverage includes shared chapter-prompt routing, production Gemini payloads, visible mixed valid/invalid output errors, preserved model times, duration forwarding/preflight, library/schema/cache failures, navigation and source selection. Automated checks do not establish live access to every provider/model or a clean-account Safari installation. The user's initial Shared chapter example was confirmed in earlier testing; bot scheduling/backfill remains their separate work.

Earlier implementation stages, superseded validation policies and their logs are retained in [preparation history](history/release-1.24-preparation-history.md). Those entries are not the active behavior or current acceptance checklist.

## Manual validation scope and App Store deferral

The user authorized publication after the shared prompt/parser and documentation changes. This release run does not independently exercise every provider/model, fresh account sign-in, clean-account Safari install or newly published bot record. Those limitations are not reported as completed tests. The separately operated bot can keep adding records without another compatible app release.

App Store work remains deferred. Its screenshots/privacy/contact/compliance checks and export/upload/submission require a separate request. The older 1.2/build 8 App Store installer is not used.

## Publication order

1. Review the intended files and final version/build. Update README download labels and the site release version to 1.24 for the release commit, remove the unpublished-candidate notice and recheck links. Do not publish a page or link claiming the release before its package exists.
2. Follow [RELEASING.md](../RELEASING.md) for Developer ID archive/export/notarization. Use `BUILD_ROOT=/private/tmp/yts-release-1.24` to avoid the Finder metadata problem recorded for 1.23. Unregister Release exports before returning to Debug Safari testing.
3. Verify architectures, versions, signatures, entitlements, notarization/stapling, Gatekeeper and the extracted ZIP. Generate actual checksums after the final artifact exists.
4. Create/push the approved `v1.24` tag and publish the verified ZIP/checksum with the prepared notes before updating default-branch/site release links. Keep the stable filename `Timestamps-and-Summaries-for-YT.zip`.
5. Push the approved app/website changes, wait for Pages, verify the public pages/assets/links and download the public ZIP to verify checksum and embedded versions again. Record real commits, paths, checksums, notarization ID and deployment run here.
6. If separately requested, create a new App Store distribution export and follow the owner submission steps. The Developer ID ZIP is not an App Store upload.

Verified final package and publication evidence follows. No App Store upload is included.


## Final notarized package

- Developer ID archive/export succeeded for arm64 and x86_64. Both host and extension report **1.24/build 10**, are sandboxed, and contain no debug `get-task-allow` entitlement.
- Apple accepted notarization submission `5c49b6d6-3d71-4007-b857-01c4a819440f`. Stapling, stapler validation, strict deep signature verification and Gatekeeper passed for the export and extracted final ZIP.
- The ZIP contains `Timestamps & Summaries for YT.app` and an `Applications` symlink targeting `/Applications`. It includes manifest 1.24 and the Shared reader, with no old comment-reader resource.
- SHA-256: `3ebd427eb63bb60332173eb13a5c839ba852af292f6c712a534999693f70e765`.
- Upload source: `/private/tmp/yts-release-1.24-20261129/artifacts/Timestamps-and-Summaries-for-YT.zip`, with `SHA256SUMS` beside it. An identical ZIP/checksum copy is retained under `build/release-1.24/artifacts/`.
- Archive and Developer ID export stay under `/private/tmp/yts-release-1.24-20261129/`, outside cloud-managed Documents, to avoid Finder metadata invalidating signatures. The accepted receipt is `notarization-info.json` in that directory.
- The live Shared chapter example returned the expected 19 chapters, including the first at `00:00`. No provider generation was performed for this read-only check.
- Generated legacy redirect HTML/README and Google verification match the separate root-site repository byte for byte, so no root-repository commit is required.

GitHub and live website verification is recorded below. No App Store export or upload is included.


## Publication resumed: November 30, 2026

The session was interrupted by a usage limit after successful notarization, package verification and restoration of the normal signed Debug host. No release commit, tag, asset upload or website deployment had occurred. On resume, the saved ZIP/checksum, accepted Apple receipt, host/manifest versions, Applications shortcut, release/Debug signatures and excluded benchmark edit were rechecked. GitHub still showed 1.23 and remote main remained at `2e4b7db`. The unchanged verified package is being published without rebuilding.

Release host locations were unregistered after packaging. The archive clean had removed the Debug product, so the normal signed Debug build was rebuilt, strictly verified and re-registered. No host or browser was manually launched. Restoration log: `/tmp/yt-release-1.24-restored-debug-build.log`.

The staged whitespace check found one extra blank line at the end of the shared loopback source. It was removed before committing. No executable code changed after packaging; the verified notarized artifact is unchanged.


## Verified publication: November 30, 2026

- Published [GitHub release 1.24](https://github.com/Hlbkomer/YouTube-Timestamps-and-Summaries/releases/tag/v1.24) at `2026-11-30T15:20:47Z`, marked latest, with the notarized ZIP and `SHA256SUMS`.
- Annotated tag `v1.24` points to source commit `ac9e49fb512b02fba46c627bfa599b2bf7b5a9d5`. The remote tag object was checked against the local annotated tag. The package/tag were published before pushing the source/site changes to `main`.
- Downloaded the ZIP through the unauthenticated stable latest-release URL. Its SHA-256 matches the verified artifact: `3ebd427eb63bb60332173eb13a5c839ba852af292f6c712a534999693f70e765`. The downloaded host/extension report 1.24/build 10 and the Applications symlink targets `/Applications`. The public checksum asset matches the local file.
- [Pages build and deployment 46449394869](https://github.com/Hlbkomer/YouTube-Timestamps-and-Summaries/actions/runs/46449394869) completed successfully for the release source commit. The Pages API reports `built`, updated at `2026-11-30T15:22:30Z`.
- Live verification passed for Home, Support, Privacy and Terms, shared navigation/canonical URLs, current 1.24 download/release links, and all four referenced style/icon/image assets. The assets match local source bytes. All four legacy root-site pages retain the correct canonical/meta/JavaScript redirects. No layout redesign or root-repository change was needed.
- Live web evidence: `/tmp/yt-release-1.24-live-web-verification.json`; public package: `/private/tmp/yt-public-latest-1.24.zip`; public checksum: `/private/tmp/yt-public-1.24-SHA256SUMS`; release API snapshot: `/tmp/yt-release-1.24-github-release.json`.
- The separate official ChatGPT preview branch remains local and preserved. The unrelated benchmark newline edit remains unchanged and outside the release commit. No App Store distribution export, upload or submission was performed.
