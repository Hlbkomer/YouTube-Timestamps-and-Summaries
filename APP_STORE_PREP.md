# App Store preparation: 1.27 (build 13)

Updated December 20, 2026. GitHub release 1.27 is handled separately from these local App Store drafts. App Store upload and submission remain deferred. Use [APP_STORE_CONNECT_COPY.md](APP_STORE_CONNECT_COPY.md) for field text and the current privacy worksheet, and [the release checklist](docs/release-1.27-readiness.md) for all release gates.

## Baselines

- Public App Store listing: [Timestamps & Summaries for YT](https://apps.apple.com/us/app/timestamps-summaries-for-yt/id6763356148?mt=12), app ID `6763356148`.
- Apple's public US listing API returned **1.0.4**, free, with `currentVersionReleaseDate` **2026-05-11T11:47:27Z**, checked November 29, 2026.
- GitHub release: **1.27 (build 13)**. The proposed App Store version is also 1.27/build 13, but no App Store distribution export/upload has been performed.
- The App Store changelog is cumulative from the older listing: [paste-ready What's New](docs/app-store-whats-new-1.27.txt).

## Prepared

- Name, subtitle, promotional text, description, keywords and reviewer instructions are in [the copy document](APP_STORE_CONNECT_COPY.md).
- Review has an account-free path: Channel chapters, the live Shared chapter example, and Apple Intelligence summaries on a compatible Mac.
- Notes explain Codex device-code sign-in, optional Grok/Gemini, the public GitHub lookup and the hidden Timeline tab.
- All cloud providers use one chapter prompt, preserve model times and validate against the video duration when available. Invalid returned rows are shown as errors, with no partial result saved.
- Public privacy and support sources describe Shared chapters and the active provider connections.
- The privacy worksheet replaces stale “all video IDs remain local” and “only cloud paths transmit viewed content” claims. It records the active Codex account header and GitHub security logging for final owner review. The official preview's host-ID/profile flow is parked and is not part of this candidate.
- The app retains its existing display name, icon, bundle identifiers, sandboxing and signing team.

## Pending gates

- [ ] User confirms the restored Codex sign-in, Chapters and Summary generation.
- [ ] User finishes bot publishing and confirms a newly published record appears without regeneration.
- [ ] Owner confirms the selected screenshots, reviewer contact details and final App Privacy selections.
- [ ] After approval, export a new **App Store Connect** distribution build for 1.27/build 13. It is separate from the Developer ID ZIP.
- [ ] Upload the new build and select it after processing. Confirm version/build and export-compliance state.
- [ ] Enter metadata, complete content-rights questions and submit only when the owner requests it.

Developer ID Release packaging is authorized for GitHub 1.27 and recorded in the release record. No App Store export, upload or submission is included. Keep signed Debug as the registered development host after packaging.

## Screenshot plan

Use the existing icon and clean example-video assets as references. Final screenshots should show the actual 1.27 UI and contain no private account details:

1. Shared chapters beside the example video, with the **Shared chapters** footer.
2. A Summary view beside Transcript.
3. Companion settings with the current providers/models and **Sign in with ChatGPT** or a connected-provider view.
4. Optional source-switch view using **Channel chapters**, **Shared chapters** and **Generated chapters**.

No new screenshot was captured from the user's desktop or browser. Existing website images remain labelled as interface previews with example content. Select/capture the final App Store set after testing rather than reusing an obsolete settings screenshot without checking it.

## Distribution and review notes

Both native targets stay sandboxed. The host uses its existing temporary loopback-server entitlement for explicit Grok authorization; the extension has no server entitlement. There is no CLI helper, Login Item or developer-operated application server. Shared chapters use public static GitHub Pages data. Users need no GitHub account or publisher token.

The existing `ITSAppUsesNonExemptEncryption = NO` declaration is unchanged. Review its processed App Store Connect state rather than assuming an old exported package proves compliance for a new build.

Apple requires the account holder's content-rights and privacy attestations. The app reads third-party YouTube content and displays chapter text; the owner should complete those questions for this actual behavior.

## Superseded package, retained for history

The October 30, 2026 App Store export at `build/app-store-1.2-20261030/artifacts/Timestamps-and-Summaries-for-YT-1.2.pkg` is **1.2/build 8**. It was not uploaded or submitted during that preparation. Its SHA-256 is `4bb1436cef8447f010a6f643295b7f6af3d6e077f58aef543f762178320ecb8b`.

That package predates Shared chapters and the current candidate and is not the 1.27 submission candidate. The earlier [1.2 What's New text](docs/app-store-whats-new-1.2.txt) is historical; use the new cumulative 1.27 copy.

## Official references

- [Distributing a Safari web extension](https://developer.apple.com/documentation/safariservices/distributing-your-safari-web-extension)
- [App Store Connect metadata](https://developer.apple.com/help/app-store-connect/reference/app-information/platform-version-information/)
- [App Privacy](https://developer.apple.com/app-store/app-privacy-details/)
- [Submitting an app](https://developer.apple.com/help/app-store-connect/manage-submissions-to-app-review/submit-an-app/)
