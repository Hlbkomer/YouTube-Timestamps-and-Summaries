# App Store Connect copy for 1.26

Prepared December 18, 2026 for version **1.26, build 12**. These are local submission drafts. Nothing has been entered, uploaded or submitted to App Store Connect. The old 1.2/build 8 package is superseded and must not be uploaded for this candidate.

Apple's public listing API was checked on November 29, 2026: the US listing is free, at **1.0.4**, with `currentVersionReleaseDate` **May 11, 2026**. This cumulative copy covers the skipped GitHub releases. The live listing is [Timestamps & Summaries for YT](https://apps.apple.com/us/app/timestamps-summaries-for-yt/id6763356148?mt=12).

The release checklist and outstanding user tests are in [docs/release-1.26-readiness.md](docs/release-1.26-readiness.md). Private reviewer contact details and final privacy answers remain account-owner inputs at submission time.

## App information

| Field | Prepared value |
| --- | --- |
| Name | Timestamps & Summaries for YT |
| Subtitle | Safari Extension for YouTube |
| Primary category | Productivity |
| Secondary category | Utilities |
| Version | 1.26 |
| Build | 12, after a new App Store distribution export |
| Price | Keep the existing free listing |
| Copyright | 2026 Matus Vojtek |
| Support URL | https://hlbkomer.github.io/YouTube-Timestamps-and-Summaries/support.html |
| Marketing URL | https://hlbkomer.github.io/YouTube-Timestamps-and-Summaries/ |
| Privacy Policy URL | https://hlbkomer.github.io/YouTube-Timestamps-and-Summaries/privacy.html |
| Privacy Choices URL | https://hlbkomer.github.io/YouTube-Timestamps-and-Summaries/privacy.html#user-choices |

Use the existing app record and SKU. Do not create a replacement listing.

## What's New in Version 1.26

Paste [docs/app-store-whats-new-1.26.txt](docs/app-store-whats-new-1.26.txt). It is cumulative from the older App Store release, rather than only describing the changes since GitHub 1.25.

## Promotional text

YouTube chapters and summaries in Safari. Reuse Shared chapters or choose Apple Intelligence, ChatGPT, Grok or Gemini.

## Description

Get chapters and summaries beside YouTube videos in Safari.

Chapters and Summary appear in YouTube's “In this video” panel alongside Transcript. A sidebar is available when that panel is absent and usable content exists. Click a chapter to jump to that moment and follow the active chapter as the video plays.

- Channel chapters supplied through YouTube
- Shared chapters prepared in advance and reused from the public library
- Generated chapters from the transcript using your selected model
- Summaries with Apple Intelligence on your Mac or your selected cloud model
- Separate model choices for chapters and summaries
- Copy chapters, summaries and transcripts
- Generation notes showing the model and elapsed time

The companion app handles connections and generation settings. Channel chapters and Shared chapters need no provider account. Shared chapter coverage is limited to published records. Apple Intelligence summaries need no cloud-provider connection on a compatible Mac.

ChatGPT uses Codex device-code sign-in. Grok uses your provider sign-in. Gemini requires your own Google AI Studio API key, with API usage billed to your Google project. Account and model availability depend on the provider. No developer-operated application server or database is used.

Requires Safari on macOS 26.4 or later. Generated chapters and summaries need captions or an available transcript. Local summaries require Apple Intelligence enabled on a compatible Mac. Cloud generation requires a connected provider.

Shared chapter lookups request a public GitHub Pages file using the video ID. The privacy policy explains this and the optional provider data flows. Generated content can be incomplete or inaccurate.

## Keywords

chapters,transcript,video notes,study,learning,navigation

## App Review information

**Sign-in required:** No for the account-free review path below. No app-specific account is required. ChatGPT, Grok and Gemini are optional provider connections. Do not provide personal provider credentials as a demo account.

**Contact details:** The owner must supply the reviewer first/last name, email and phone in App Store Connect. These private fields are not copied into public files.

### Review notes

```text
This app contains a Safari web extension for macOS 26.4 or later. Both native targets are sandboxed. No command-line client, Login Item or background helper is installed.

Review without a provider account:
1. Launch the macOS app, click Open Safari Extension Settings, enable the extension and allow access to YouTube.
2. Leave Chapters set to Shared chapters first.
3. Open https://www.youtube.com/watch?v=9mFfyMWGKiw in Safari. This public example has a pre-generated Shared chapter record. The extension displays its clickable chapters beside the video. The public library is at https://hlbkomer.github.io/YouTube-Shared-Chapters/chapters/9mFfyMWGKiw.json.
4. YouTube-provided chapters on other supported videos are displayed as Channel chapters. Both Channel chapters and Shared chapters work without signing in.
5. On a compatible Mac with Apple Intelligence enabled, select Apple Intelligence as the Summary model, open a video with captions and select Summary. This path runs locally and requires no provider account.

Optional provider paths:
- Sign in with ChatGPT displays a Codex device pairing code and opens the provider sign-in page. Account/model eligibility and provider limits apply. Existing valid Codex connections can be reused.
- Grok uses browser OAuth. Gemini uses the user's Google AI Studio API key.
- All three cloud providers use one chapter prompt. Chapter generation starts with an available transcript. When video duration is known, the app checks chapter timestamps against it. Invalid returned rows show an error and no partial result is saved.
- Generated chapters and provider summaries send transcript text to the selected provider. Shared chapter files are read from public GitHub Pages without cookies or account credentials; their request path includes the video ID.

Chapters and Summary appear alongside Transcript in YouTube's In this video panel when that surface is available. A standalone sidebar is used when the panel is absent and usable transcript or existing chapter content is available. Pages without usable content are left unchanged. Timeline is hidden in the integrated tab row.

The Chapters footer cycles through the available sources in the same order as the Chapters setting. When a Shared record is missing, the app tries the next source. No YouTube comments are read or posted by the extension. The separately operated chapter bot is not part of the app installation.

YouTube controls video, caption and panel availability. If the example video becomes unavailable, use another public video with Channel chapters, or a public record currently present in https://github.com/Hlbkomer/YouTube-Shared-Chapters.
```

## App Privacy draft

This section supersedes the build 8 mapping. It is a technical preparation worksheet, not a record of submitted answers. Use the current [Apple App Privacy definitions](https://developer.apple.com/app-store/app-privacy-details/) and reconcile the final selections with provider practices and the updated public policy before publishing the label.

Proposed top-level answers remain **Yes, data is collected** and **No, the app does not track users across apps or websites**. There are no advertising, analytics or data-broker SDKs. Optional cloud paths and third-party retention must be included. Apple defines collection by off-device access beyond the real-time request; local storage alone does not establish collection.

### Current data-flow worksheet

| Data | Prepared disclosure and purpose | Evidence / final check |
| --- | --- | --- |
| Other User Content | App Functionality; linked to the user; no tracking | Transcript-derived requests go directly to the selected provider account/project. Retain Other Purposes only where the supported provider settings actually permit additional retained uses. |
| Browsing History | App Functionality; conservatively linked; no tracking | The transcript reveals viewed video content. Separately, Shared lookups send the current video ID in a GitHub Pages path even without cloud-provider sign-in. The old claim that this happens only during cloud generation is obsolete. |
| User ID | App Functionality; linked; no tracking | Codex generation sends the ChatGPT account identifier from the access token when available. Provider-authenticated requests remain associated with the selected account. |
| GitHub request IP / security logs | Include the retained third-party handling; finalize its matching data type and linkage in the current questionnaire | GitHub Pages records IP addresses for security. Apple says the relevant type depends on how IP data is used; do not reuse the old blanket exclusion of Diagnostics/Device ID or infer that unauthenticated means unlinked. |

The app does not derive location from IP addresses, request location access, upload contact lists, send provider tokens to GitHub, or automatically contribute a user's generated results to the chapter library. Codex sign-out clears its local tokens and expiry metadata. The parked official-preview registration and credential namespace are not read or changed by this connection.

Do not copy the old “finalized” build 8 table unchanged. The video-ID lookup is a concrete new data flow. The label's final IP categorization, purposes and linkage are still owner review items, with the evidence above prepared for that review. This does not block local app testing.

### References

- [Apple: platform version information and field limits](https://developer.apple.com/help/app-store-connect/reference/app-information/platform-version-information/)
- [Apple: App Privacy definitions and IP-address guidance](https://developer.apple.com/app-store/app-privacy-details/)
- [GitHub Pages data collection](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages#data-collection)
- [Current ChatGPT/Codex connection and parked official preview](docs/chatgpt-integration.md)
- [Google Gemini API terms](https://ai.google.dev/gemini-api/terms)

## Submission handoff

After user testing and bot readiness: capture current screenshots, confirm the privacy selections, create/update macOS version 1.26 in the existing app record, upload a newly exported App Store build 12, select it after processing, supply private review contact details, and complete Apple's compliance/content-rights questions. The project declares `ITSAppUsesNonExemptEncryption = NO`; confirm the processed build agrees. Keep release timing manual if the owner wants to coordinate distribution.

Do not upload the historical 1.2 package. Do not submit or release from these draft files automatically.
