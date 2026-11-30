# Release 1.24 candidate (historical record)

Archived November 29, 2026. This preserves earlier decisions and validation evidence. Statements about the current build below refer to the stage recorded at the time. For active behavior, use [the current guide](../release-1.24-readiness.md) and [the workflow](../generation-workflow.md).

Prepared November 29, 2026. Version **1.24**, build **10**, proposed tag **v1.24**. This is an unpublished candidate for user testing, not a completed release. No Release archive, notarization, App Store export, app-repository push, website deployment or review submission is authorized by this preparation record.

## Baselines and scope

- GitHub latest release was checked on November 29, 2026: [1.23](https://github.com/Hlbkomer/YouTube-Timestamps-and-Summaries/releases/tag/v1.23), published at `2026-11-29T10:45:02Z`. It remains the public download while this candidate is tested.
- Apple's public US listing API returned [App Store version 1.0.4](https://apps.apple.com/us/app/timestamps-summaries-for-yt/id6763356148?mt=12), free, with release timestamp `2026-05-11T11:47:27Z`. Its changelog therefore needs the cumulative changes.
- The separate [Shared chapter repository](https://github.com/Hlbkomer/YouTube-Shared-Chapters) is already public and deployed. The user confirmed the example's Shared chapters work in Safari. Bot publishing and backfill remain in the user's bot environment.
- The candidate uses restored Codex device-code authorization and its backend endpoint with this app's own identity. It also includes Shared chapters from GitHub, the three chapter-source names and Grok callback reliability fixes. The official ChatGPT plan-usage implementation is parked on local branch `codex/chatgpt-plan-integration-preview` at `4e20be6ae375450c7aea96c5c138a57dbb80b6e7`. Comment scanning is removed. Models, defaults, low thinking and cost ordering are unchanged. No model-specific settings migration or retired-ID remapping is introduced.

## Prepared files

| Item | Source |
| --- | --- |
| App, extension and test versions | Xcode project: 1.24/build 10 in all configurations |
| WebExtension version | `Resources/manifest.json`: 1.24 |
| Repository changelog | [CHANGELOG.md](../../CHANGELOG.md), Unreleased section |
| GitHub release notes | [github-release-1.24.md](../github-release-1.24.md) |
| App Store cumulative What's New | [app-store-whats-new-1.24.txt](../app-store-whats-new-1.24.txt) |
| App Store metadata and review notes | [APP_STORE_CONNECT_COPY.md](../../APP_STORE_CONNECT_COPY.md) |
| App Store preparation and screenshot plan | [APP_STORE_PREP.md](../../APP_STORE_PREP.md) |
| Website copy and version | Home, Support, Privacy, Terms and `_config.yml` |
| Connection and library design | [ChatGPT](../chatgpt-integration.md), [Shared chapters and bot handoff](../shared-chapters.md) |
| Local paste-ready metadata and export settings | `build/release-prep-1.24/`, ignored build output |

The website source and README are staged for 1.24. Their next-release links are expected to become valid only after publication. Do not push the prepared public pages before the matching 1.24 package exists. The live website and downloads have not been changed. Existing layout, icon, example images and legacy root redirects are preserved. No redesign, slogan, badge section or comment UI is added.

## User-owned acceptance gates

- [ ] The restored Codex connection is available, or fresh device-code sign-in succeeds when needed.
- [ ] One small Chapters request and one Summary request succeed through that connection, with the selected model and expected notes. Record actual access errors if any; do not infer access from model listings or change defaults to hide an account restriction.
- [ ] The bot checks for a shared record before generating, publishes validated saved output and retries publication without regenerating.
- [ ] One newly published bot record, beyond the initial seed, appears in the extension as Shared chapters without a chapter-generation job.
- [ ] The user finishes the desired backfill of old results or accepts the initial coverage.
- [ ] Owner accepts the tested candidate and requests final packaging/publication.

Automated checks do not replace those live tests. User testing of the initial Shared chapter example is confirmed. The official ChatGPT preview failed with an authorization-code rejection followed by an unavailable required permission for the selected workspace/plan, and was parked at the user's request. Live testing of the restored Codex connection and fresh bot publication remains pending. See [connection status](../chatgpt-integration.md) for the preserved preview and the limits of the eligibility evidence.

## App Store owner inputs

- [ ] Confirm the refreshed App Privacy worksheet against actual third-party handling, including GitHub video-ID/IP requests and ChatGPT identity/installation identifiers.
- [ ] Select current screenshots with no private account information, following the prepared plan.
- [ ] Supply private App Review contact fields and complete Apple's content-rights and compliance questions.
- [ ] Request a new App Store distribution build and upload/submission when ready.

The old 1.2/build 8 App Store package is superseded. Its existence is not evidence that 1.24 has been exported, uploaded or reviewed. No final privacy selections or owner attestations are submitted by these files.

## Final publication procedure, after approval

1. Review and commit only the intended app/release files. Leave the unrelated benchmark newline edit in `test-results/apple-video-analysis/2026-07-26-shared-map-v1/outputs/01-movie-review-b_W0z6hZlrI/02-separate-chapters.txt` out. Keep ignored local build output, the separate data-repository checkout and all credentials out of the app commit.
2. Perform the final Developer ID archive/export/notarization using [RELEASING.md](../../RELEASING.md). Use `BUILD_ROOT=/private/tmp/yts-release-1.24` to avoid the Finder metadata problem observed during 1.23 packaging. Keep signed Debug as the only registered host during development; unregister Release exports before returning to Debug Safari testing.
3. Verify both architectures, host/extension/manifest versions, signatures, sandbox entitlements, notarization/stapling, Gatekeeper and the extracted ZIP's Applications shortcut. Create real checksums only after the final artifact exists.
4. Create annotated tag `v1.24` at the reviewed source commit. Upload the verified ZIP and checksum as the 1.24 GitHub release, using the prepared release notes. Publish the package/tag before pushing the website/main update, following the 1.23 publication pattern. The stable ZIP filename remains `Timestamps-and-Summaries-for-YT.zip`.
5. Push the approved app source and prepared website. Wait for Pages success, then verify Home, Support, Privacy, Terms, image/style assets, canonical/navigation URLs and the 1.24 release/download links. Legacy root pages still redirect to the same project site.
6. Download the public ZIP again and verify its checksum and embedded versions. Record source/tag commits, artifact paths, checksums, notarization submission ID and Pages run here. None exist for 1.24 yet.
7. If separately requested, export the tested archive for App Store Connect with the prepared export settings, verify 1.24/build 10, upload it and complete the owner submission steps. Do not reuse the Developer ID ZIP as the App Store upload.

Later chapter additions are handled in the data repository and do not require a new app release once users have a compatible extension.

## Validation evidence

The following evidence was recorded before the Codex rollback on November 29, 2026. It describes the parked official-preview candidate, not validation of the restored connection:

- 135 JavaScript checks passed.
- 66 signed Debug native test cases passed across 70 runs. No opt-in live generation was enabled.
- The normal signed Debug rebuild and strict deep signature verification passed.
- Built host and extension Info.plists both report 1.24/build 10; the packaged manifest reports 1.24. The packaged Shared chapter reader is present and the removed comment-reader resource is absent.
- All six project configurations, manifest, website version and README release links agree on the prepared version. Property-list/JSON parsing and whitespace checks passed.
- 41 local documentation links, the existing shared public-page layout and homepage image targets passed source validation. The site was not rendered by a local Jekyll installation or deployed in this pass.
- Paste-ready App Store fields fit the checked limits: name 29, subtitle 28, promotional text 118, description 1807, keywords 57, What's New 548 and review notes 2491 characters. Counts are retained in `build/release-prep-1.24/metadata-lengths.json`.
- Prepared App Store export settings parse correctly, use `app-store-connect`/`export`, and disable automatic version/build rewriting. No archive/export command was run.
- No high-confidence GitHub/API token or private-key patterns were found in changed/new source or documentation.

Local evidence logs are `/tmp/yt-release-1.24-js-tests.log`, `/tmp/yt-release-1.24-native-tests.log` and `/tmp/yt-release-1.24-build-final.log`. Those logs describe the earlier official-preview build. Prior 1.23 packages are not 1.24 publication evidence. The app repository remains uncommitted and unpushed, with HEAD still `2e4b7db`.

## Codex restoration: November 29, 2026

At the user's request, the official plan-usage preview is preserved in local branch `codex/chatgpt-plan-integration-preview` at `4e20be6ae375450c7aea96c5c138a57dbb80b6e7`. The current worktree restores Codex device-code sign-in, the pairing-code UI and the Codex backend. This is an explicit connection rollback, not a model-settings migration or credential conversion. The preview credential namespace is untouched. The checkpoint was created with a temporary Git index; the normal index and main branch were not advanced. The unrelated benchmark edit was excluded.

The app's own User-Agent/originator and SSE Accept header remain. Shared chapter code, source names, Grok callback implementation, catalog caching, model choices, defaults and reasoning settings are unchanged from the checkpoint. The callback cancellation regression is retained under the Grok tests after removing the official-preview test file from active build inputs.

Current release notes, App Store drafts, paste-ready metadata, support, privacy and security documentation describe the restored connection. No unconditional ChatGPT reconnection requirement, official-preview account selector or Manage usage feature is advertised for this candidate. A user with valid old Codex credentials may reuse them; otherwise device-code sign-in is required. The failed official preview does not prove Free-account eligibility or ineligibility for the restored connection.

Validation and final Debug signature evidence for this restoration are recorded below. No credentialed generation, manual app/browser launch, Release packaging, main-branch commit/push, website deployment or Apple upload is included.

Restoration validation completed:

- 133 JavaScript checks passed (`/tmp/yt-codex-rollback-js-tests.log`).
- 52 signed Debug native cases passed across 56 runs, including the retained Grok callback cancellation regression (`/tmp/yt-codex-rollback-native-final.log`). Live provider smoke tests were not enabled. An earlier method-only Xcode filter selected no tests; the final full-target run confirms the regression actually executed.
- The final normal signed Debug build passed (`/tmp/yt-codex-rollback-build-final.log`), followed by strict deep signature verification. Host and extension both report 1.24/build 10. Packaged HTML/JavaScript contains the restored Codex pairing UI.
- 77 local documentation links were checked, draft metadata regenerated within field limits, and whitespace checks passed. The new implementation and its tests were verified in the preserved branch and are absent from active build inputs.
- The current worktree's Shared chapter reader/integration, catalog cache fix and Grok callback implementation were compared byte-for-byte with the checkpoint. The main branch remains at `2e4b7db`; the checkpoint is local only. Nothing was pushed, deployed, Release-packaged or uploaded to Apple.

## Shared Gemini/ChatGPT validation: November 29, 2026

At the user's request, Gemini and ChatGPT now share `ProviderTimestampText.aligned`. It replaces Gemini's exact-cue rejection with the existing ChatGPT 20-second alignment policy, last-cue-plus-10-second bound, 120-character title limit, sorting and duplicate removal. Both providers use one common parser for plain/bracket/list/Markdown formats and split timestamp/title lines. Invalid clocks and missing source cues cannot produce chapters. Grok's strict validator and Shared chapter schema remain unchanged. Models, thinking, prompts and saved settings are unchanged.

All 134 JavaScript checks and 55 signed Debug native cases across 59 runs passed. Coverage includes distance/end boundaries, equal-distance tie handling, zero/hour timestamps, malformed clocks, missing cues, title limits, sorting/deduplication and nearby times through every Gemini model's mocked production path. No live provider requests were enabled. Logs: `/tmp/yt-shared-timestamp-js-tests.log` and `/tmp/yt-shared-timestamp-native-final.log`. This validation supersedes the restoration-only counts above for the active candidate.

## Simplified parsing for all providers: November 29, 2026

The user requested preserving model timestamps with only parsing, valid-clock and actual-video-bound checks. All three active cloud providers now use `ProviderTimestampText.parsed`. This supersedes both Grok's exact-cue validator and the temporary shared Gemini/ChatGPT alignment described above. Transcript-cue lookup, snapping, the final-cue-plus-10-second bound, title-length limit, sorting and duplicate removal are removed. Model timestamp values, order and duplicates are preserved. Formatting can be normalized without changing time values.

The content script passes actual video duration through background/native routing to every Chapters provider. Video details are preferred, with an ad-excluding main-media duration fallback. Missing/non-finite/nonpositive duration stops before a provider generation request and asks for retry; no transcript-end guess is used. Summary and Shared chapter schema validation are unchanged. Existing generated session caches are not invalidated or migrated; use a fresh generation when testing.

The complete active workflow is documented in [generation-workflow.md](../generation-workflow.md). Current architecture and provider guides, changelog and prepared GitHub notes agree with it. The earlier official ChatGPT checkpoint remains intact and local. No new settings migration, model changes, push or Release packaging is included.

Validation completed:

- 135 JavaScript checks passed, including duration routing to every provider (`/tmp/yt-simple-chapter-js-final.log`).
- Xcode structured results report 56 native test cases passed, zero failures (`/tmp/yt-simple-chapter-native-final.log`, structured summary `/tmp/yt-simple-chapter-test-summary.json`). No opt-in live generation was enabled.
- Native coverage includes preserved off-cue times, common formatting and split timestamp/title output, video boundaries, malformed/negative/overflow clocks, retained ordering/duplicates/long titles and pre-request rejection of unavailable duration. Gemini production mocks cover every current model and retain credentials after errors.
- The normal signed Debug build and strict deep signature verification passed (`/tmp/yt-simple-chapter-debug-build.log`). Host and extension remain 1.24/build 10. Packaged background/content/helper scripts match current source.
- 88 local documentation links and whitespace checks passed. The app and Safari were not manually launched or controlled. No paid provider request, app-repository push, website deployment, Release package or Apple upload was made.

## Visible invalid-output errors: November 29, 2026

The user requested that invalid chapter times remain visible for diagnosis rather than being silently dropped. `ProviderTimestampText.parsed` now throws a typed error for invalid clock values/formats, missing titles and out-of-video times. It includes the original returned line. A response without any timestamp/title pairs is also reported with its returned text. All three providers surface that error and save no successful partial result. Gemini reports zero accepted chapters on this path, and its API/network credential-redaction behavior remains separate. Codex parser errors bypass the string-based authentication-invalidation heuristic so model output cannot cause a sign-out.

Chapters still render as plain timestamp/title rows. Incidental model list/Markdown formatting is removed during parsing and never turns the chapter UI into a bulleted list. Prompts were not changed during this review; ChatGPT and Grok share the same template, while Gemini retains the two additional exact-cue/plain-format instructions.

All 135 JavaScript checks and the signed Debug native suite passed. Native tests verify mixed valid/invalid responses fail visibly with the offending line and no saved partial text. Evidence: `/tmp/yt-visible-chapter-errors-js.log`, `/tmp/yt-visible-chapter-errors-native.log`, and the structured `/tmp/yt-visible-chapter-errors-summary.json`. No live generation, manual UI launch, push or Release packaging was performed.

## One chapter prompt: November 29, 2026

ChatGPT, Grok and Gemini now share `Shared/ProviderChapterPrompt.swift`. Its system instruction and prompt wording match the previous ChatGPT/Grok template, verified against the committed source. Gemini's two additional exact-copy/formatting rules are removed. Language selection and trimmed transcript insertion are shared. Unused per-provider language-instruction helpers were removed. Models, settings, reasoning, summaries and visible chapter-error handling are unchanged.

All 135 JavaScript checks and 57 signed Debug native cases passed, with zero failures. The actual Gemini Chapters request body is checked against the shared builder for every current Gemini model; source-routing checks ensure all three providers use the shared instructions/prompt. The normal signed Debug rebuild and strict deep signature verification passed. Logs: `/tmp/yt-shared-chapter-prompt-js.log`, `/tmp/yt-shared-chapter-prompt-native.log`, `/tmp/yt-shared-chapter-prompt-summary.json`, `/tmp/yt-shared-chapter-prompt-build.log`.

The current workflow document contains the shared prompt template. Provider guides and candidate release notes are updated. No live generation, manual app/browser launch, app-repository push, website deployment or Release packaging was performed.
