# Documentation

Published GitHub version **1.24/build 10**, November 30, 2026. GitHub publication, download verification and website deployment are recorded in [the release record](release-1.24-readiness.md). App Store upload/submission remains deferred.

## Current implementation

| Topic | Document |
| --- | --- |
| Chapter sources, exact common prompt, parsing, summary and caching | [Generation workflow](generation-workflow.md) |
| Overall design and implementation boundaries | [Architecture](../ARCHITECTURE.md) |
| Signed Debug development and checks | [Development](development.md) |
| YouTube panel, navigation and hidden Timeline | [Native panel integration](native-panel-integration.md) |
| Shared GitHub library and bot handoff | [Shared chapters](shared-chapters.md) |
| Active Codex connection and parked official preview | [ChatGPT](chatgpt-integration.md) |
| API key, requests and limits | [Gemini](gemini-integration.md) |
| OAuth, callback recovery and requests | [Grok](grok-integration.md) |
| Current models, defaults and ordering | [Model catalog](model-catalog.md) |
| On-device summary design and experiments | [Apple Intelligence summary record](macos27-summary.md), [Debug video-map prototype](apple-intelligence-video-map.md) |
| Credentials and output/error handling | [Security](../SECURITY.md) |
| Support and public policies | [Support](support.md), [Privacy](privacy.md), [Terms](terms.md) |

## Release preparation

- [1.24 release record](release-1.24-readiness.md), [GitHub notes](github-release-1.24.md), [cumulative App Store What's New](app-store-whats-new-1.24.txt).
- [Changelog](../CHANGELOG.md), [release procedure](../RELEASING.md), [App Store preparation](../APP_STORE_PREP.md), [App Store copy/privacy worksheet](../APP_STORE_CONNECT_COPY.md).
- Previous records: [1.23](release-1.23-readiness.md), [1.2](release-1.2-readiness.md), [1.1](release-1.1-readiness.md). Their notes describe those releases, not the development candidate.

## Historical decisions and evidence

Earlier provider/model/default and validator choices are retained for traceability. They are not current setup instructions:

- [Gemini history](history/gemini-integration-history.md), [model catalog history](history/model-catalog-history.md), [1.24 preparation history](history/release-1.24-preparation-history.md).
- [Codex compatibility investigation](codex-compatibility-2026-11-29.md), [Timeline audit](timeline-history-audit-2026-10-18.md), [chapter integration investigation](chapter-integration-investigation.md).
- [July code complexity review](code-complexity-review.md), [July hardening record](code-review-hardening-2026-07-24.md), [retired Astra validation](chatgpt-astra-support.md).

Current workflow/model guides take precedence over historical descriptions. No old report is authorization to ship, change saved settings or reintroduce retired paths.
