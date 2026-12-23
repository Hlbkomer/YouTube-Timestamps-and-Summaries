# Development

See the [documentation index](README.md) and [1.29 release record](release-1.29-readiness.md). Use signed Debug for routine development.

## Build and run

1. Open `YouTube Timestamps and Summaries.xcodeproj` in Xcode.
2. Set your Apple development team for the app and extension targets.
3. Run the macOS app using the signed Debug configuration.
4. Enable the extension in Safari Settings and allow access to YouTube.
5. Connect a provider and choose Chapters and Summary models in the app. Apple Intelligence summaries are available on compatible Macs without a cloud connection.

Use signed Debug builds for routine development and Safari testing. Keep only the normal Debug host registered on the development account. See [AGENTS.md](../AGENTS.md) and [Development Safari Testing](../RELEASING.md#development-safari-testing) before building a Release package.

## Automated checks

```sh
node --test tests/js/*.test.cjs
xcodebuild -project 'YouTube Timestamps and Summaries.xcodeproj' \
  -scheme 'YouTube Timestamps and Summaries' -configuration Debug \
  -destination 'platform=macOS,arch=arm64' test \
  '-only-testing:YouTube Timestamps and SummariesTests'
```

Keep normal development signing enabled. These commands do not enable live provider smoke tests; do not set their opt-in environment flags unless live calls are authorized. The current evidence and log paths are in the candidate checklist. Use a fresh generation to test prompt/parser changes because existing session results are retained.

## Extension routing

The full `content.js` integration is scoped to YouTube watch/live pages. Do not broaden it to Shorts, feeds, subscriptions or the homepage.

The smaller `route-guard.js` runs on broader YouTube pages to turn watch/live transitions into full navigations so Safari injects the content script. It includes navigation-event and URL-change fallbacks.

During video navigation, the content script preserves the outgoing panel until the destination commits, then clears the previous results. Async generation is matched to its video and request identity. Details are in the [native panel notes](native-panel-integration.md); `tests/js/manifest-routing.test.cjs` protects the script scope.

## Technical documentation

- [Generation workflow](generation-workflow.md)
- [Transcript and generation architecture](../ARCHITECTURE.md)
- [Native YouTube panel integration](native-panel-integration.md)
- [Provider model catalog](model-catalog.md)
- [Gemini API-key connection and generation](gemini-integration.md)
- [ChatGPT/Codex connection and preserved official preview](chatgpt-integration.md)
- [Shared chapter library and bot publishing](shared-chapters.md)
- [Grok OAuth, callback recovery and generation](grok-integration.md)
- [Apple Intelligence summaries by macOS version](macos27-summary.md)
- [Release 1.29 validation record](release-1.29-readiness.md)
- [Published 1.28 validation record](release-1.28-readiness.md)
- [Published 1.27 validation record](release-1.27-readiness.md)
- [Published 1.26 validation record](release-1.26-readiness.md)
- [Published 1.25 validation record](release-1.25-readiness.md)
- [Published 1.24 validation record](release-1.24-readiness.md)
- [Published 1.23 validation record](release-1.23-readiness.md)
- [Signing, notarization and distribution](../RELEASING.md)

Provider credentials stay in macOS Keychain. Cloud generation sends the transcript directly to the selected provider; Apple Intelligence summaries run locally. Shared chapter lookups send the video ID to the public GitHub Pages library. See the [privacy policy](privacy.md) for the full data flow. Do not commit credentials, private browsing captures or local build artifacts.
