# Shared chapters: design and bot setup

Version 1.24 reads a public library of pre-generated chapters. The bot generates once with search grounding, and every extension user can reuse the same stored result without spending model usage again. The library uses a GitHub repository and GitHub Pages, with no database or application server.

- Repository: [Hlbkomer/YouTube-Shared-Chapters](https://github.com/Hlbkomer/YouTube-Shared-Chapters)
- Bot instructions and publisher helper: [BOT_SETUP.md](https://github.com/Hlbkomer/YouTube-Shared-Chapters/blob/main/BOT_SETUP.md)
- Public path: `https://hlbkomer.github.io/YouTube-Shared-Chapters/chapters/<videoId>.json`
- Schema: [schema.json](https://github.com/Hlbkomer/YouTube-Shared-Chapters/blob/main/schema.json)

## Why the storage changed

The original design deliberately used YouTube comments as shared storage. The scheduled bot scans selected channels and prepares high-quality, search-grounded chapters. Publishing the result as a comment attached it to the video, made it available to other viewers and avoided adding a database or backend. The extension's sidebar was always the presentation surface; showing the original comment was never required.

The weakness was finding the stored text reliably. A short scan of top/newest comments could miss older records; scanning every comment could delay generation. GitHub provides one known file address per video, so discovery needs one direct request and is independent of YouTube's comment ordering and comment schema. Git history also keeps the published records separate from the app's transient caches.

The former comment-reading code, author matching, pagination and comment fixtures are removed. Comments are not a fallback. The bot may continue posting them for people who do not use the extension. No model settings migration or additional configuration is introduced.

## Sources and presentation

Source order under **Prefer existing chapters when available** is **Channel chapters**, **Shared chapters**, then **Generated chapters** with the user's chosen model. **Always generate chapters** and the per-video generated-chapter override still apply. Captions and source-switch buttons use those names. Shared chapters appear as ordinary clickable rows, with the existing seeking, copying and playback highlighting. No comment link or extra comment controls are present. Summary generation is independent.

Shared chapters can be shown without a cloud-provider connection or transcript. A missing file, malformed response or temporary library outage falls back to normal generation when available. Previously displayed results remain stable for the video session.

## Public record format

Each file is named `chapters/<videoId>.json`:

```json
{
  "schemaVersion": 1,
  "videoId": "9mFfyMWGKiw",
  "chapters": [
    { "startSeconds": 1, "title": "Introduction" },
    { "startSeconds": 171, "title": "Next topic" }
  ],
  "generatedAt": "2026-11-29T12:00:00Z",
  "model": "ACTUAL_MODEL_ID",
  "searchGrounded": true
}
```

Required fields are `schemaVersion`, `videoId` and `chapters`. Optional provenance is `generatedAt`, `model`, `searchGrounded` and `sourceCommentId`. Only documented fields are accepted by the publisher. Unknown original generation metadata is omitted rather than invented. Search grounding is recorded by the bot; the app validates record structure and timing rather than independently verifying the research.

Records contain 2 to 300 one-line chapter titles and strictly increasing, nonnegative integer seconds. The first chapter may start at zero, one second or later, without shifting. Files are limited to 128 KiB. The app verifies schema version and video binding; the content script additionally checks video duration when known. Chapter text uses the existing HTML-escaping renderer.

The initial record imports all 19 chapters from the owner's existing public bot comment on [the example video](https://www.youtube.com/watch?v=9mFfyMWGKiw). The original model, generation time and grounding metadata were not available and are not asserted in that record.

## What changes in the bot

1. Check for a record before generating. Use the repository's current `main` record when avoiding duplicate model work matters, since the Pages deployment can lag behind a commit.
2. Keep the existing search-grounded generation step when no record exists or a deliberate refresh is requested.
3. Publish the chapter text using the supplied `scripts/publish.py`, or write the equivalent schema with the bot's GitHub client. The helper accepts the bot's existing plain timestamp text, ignores an introduction/footer and preserves original times, including `00:00` and `00:01`.
4. Keep the generated result and generation metadata until publication succeeds. Retry publishing saved output after a failure instead of calling the model again.
5. Backfill the bot's existing saved chapter results, or import existing comment text once outside the extension, without calling the model again. Omit any unknown generation metadata.
6. Continue or stop posting YouTube comments independently. App discovery does not depend on them.

Create a fine-grained publisher token restricted to the new data repository with **Contents: read and write**, and store it in the bot's secret environment as `SHARED_CHAPTERS_TOKEN`. The extension reads public files and receives no GitHub token. The bot's source and scheduler have not been modified in this workspace.

Example after cloning the data repository into the bot's environment:

```sh
python3 scripts/publish.py \
  --video-id '9mFfyMWGKiw' \
  --input '/path/to/generated-chapters.txt' \
  --model 'ACTUAL_MODEL_ID' \
  --generated-at '2026-11-29T12:00:00Z' \
  --search-grounded
```

Use `--dry-run` to review JSON without publishing. Pass actual model/time/grounding values, retaining the original time when retrying or backfilling. New commits run the repository's validation and Pages deployment workflow. No app release is required for later chapter additions once users have the updated extension.

## Lookup, caching and privacy

`shared-chapters.js` sends only the video ID through `background.js` and `getSharedChapters`. `SharedChapterLibrary.swift` validates the identifier, constructs the URL on a fixed host, and performs an unauthenticated native HTTPS GET. There is no extra Safari host permission, page-level cross-origin fetch, GitHub API call from the app, cookie, transcript upload or provider credential. Redirects are refused.

The native request has a three-second network deadline; the page wait is capped at five seconds. Concurrent readers share work. Native cache TTLs are one hour for successful records, five minutes for missing files and 15 seconds for transient failures. The page retains completed lookups for its video session. Reload after a new deployment if that page previously cached a miss. Navigation cancels old page waiters and ignores stale results.

GitHub Pages receives a video-specific file path and request IP address, as disclosed in [the privacy policy](privacy.md). The bot publishes selected public-video chapter text only. No extension user's generated results are automatically contributed. Hosting and repository growth remain subject to [GitHub Pages limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits).

## Validation

JavaScript checks cover known-path lookup results, all 19 seed chapters, video/duration binding, integer/order/title validation, nonzero first times, shared requests, deadline/failure fallback, navigation, generation suppression, summary independence and display without a connected provider. Native tests cover fixed URLs, credential-free requests, schema/size validation, cache TTLs, coalescing and HTTP failures. The data repository also tests its text publisher and validator before deployment.

Shared chapters ship in GitHub version 1.24/build 10. Publication and package evidence are in [the release record](release-1.24-readiness.md). App Store publication remains deferred; the user continues bot publishing/backfill independently.

During initial Shared chapter validation on November 29, 2026, all 135 JavaScript checks, 66 signed Debug native cases (70 runs) and six data-repository publisher/validator tests passed. This was before parking the official ChatGPT preview; current full-candidate counts are 135 JavaScript checks and 57 native cases, recorded in the release checklist. The normal Debug rebuild and strict signature verification passed. The public Pages response for `9mFfyMWGKiw` was read without credentials and parsed by the actual sidebar module into 19 chapters, from `00:00` to `58:47`. The built extension contains `shared-chapters.js` and no obsolete comment-reader resource.

The separate data repository is public at commit `15be53a0cbd3eed684d1e63ecc1d0d4ac2deb8b2`. Its [validation and deployment run](https://github.com/Hlbkomer/YouTube-Shared-Chapters/actions/runs/46294183568) completed successfully. Only that repository was pushed. The bot's publisher credential, scheduling integration and bulk backfill remain for the bot environment.
