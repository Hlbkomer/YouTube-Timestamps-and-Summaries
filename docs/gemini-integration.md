# Gemini integration

Implementation status: November 29, 2026. This guide describes version 1.24/build 10. See [the workflow](generation-workflow.md) for chapter source selection, transcript retrieval, the exact shared prompt, parsing and caching.

## Connection and billing

Gemini uses the official Developer API with the user's Google AI Studio API key. API billing, quotas and any redeemed credits belong to the user's Google project. A Google AI Pro subscription is not used as app authentication and does not make these API calls unlimited. Review applicable credits and billing in the user's Google account. The app does not reuse Gemini CLI, Antigravity or browser-session tokens.

1. Open the companion app's Gemini connection panel.
2. Create a key through **Open Google AI Studio**.
3. Enter it and choose **Connect Gemini**.
4. Select Gemini and the desired Chapters/Summary models.

Connection validation checks model metadata without a generation call. It confirms key/model access, not available inference quota or credit. Once connected, the key input is disabled. **Remove API Key** must delete the saved key before a replacement can be entered. The saved key never returns to app state or page scripts.

## Models and request limits

| Picker order | API model ID | Role | Thinking | Combined thinking/output ceiling |
| --- | --- | --- | --- | ---: |
| Gemini 4 Neon | `gemini-4-neon` | Optional | LOW | 65,536 tokens |
| Gemini 4 Hydrogen | `gemini-4-hydrogen` | Default | LOW | 65,536 tokens |
| Gemini Flash (latest) | `gemini-flash-latest` | Optional alias | LOW | 16,384 tokens |

Ordering follows the curated descending cost order. Valid saved choices remain authoritative; unsupported settings use generic provider-default validation. There are no model/version migrations or retired-ID replacement mappings.

Flash's returned `modelVersion` identifies the version used in result notes and diagnostics. A missing returned version falls back to the selected label. Settings retains the latest alias. Cached results retain their recorded model label.

## Generation and parsing

`Shared/GeminiGenerationService.swift` calls `Shared/ProviderChapterPrompt.swift` for exactly the same chapter system instruction and prompt used by ChatGPT and Grok. The previous Gemini-only rules are removed. The prompt requests chronological plain timestamp/title lines grounded in the timestamped transcript, without a target count or minimum spacing. Summary uses `Shared/ProviderSummaryPrompt.swift` and the existing selected-provider transcript preparation.

All cloud providers use `Shared/ProviderTimestampText.swift`. It preserves model time values and checks valid clocks, nonempty titles and the actual video duration. Common formatting can be normalized to plain chapter rows. There is no transcript-cue matching, timestamp snapping, count/title-length ceiling, sorting or duplicate removal. An invalid row fails the result and shows the original returned line; no successful partial chapter list is saved. Missing video duration stops before a generation call and asks for retry.

Generation uses one `models.generateContent` request per result. Requests include a system instruction, transcript prompt, explicit LOW thinking and `includeThoughts: false`. Candidate count and sampling parameters are omitted. There is no video upload, search tool, conversation history, automatic paid retry or fallback to another model/provider. Only a completed `STOP` candidate with visible text succeeds; blocked, empty or truncated responses fail. Summary does not pass through the chapter parser.

## Credentials, network and diagnostics

`Shared/GeminiAPIClient.swift` stores the key in a separate shared data-protection Keychain service. Requests authenticate with the `x-goog-api-key` header, never a URL parameter. Native ephemeral sessions refuse redirects. The extension needs no additional Google Safari host permission and uses no helper or developer-operated server.

Connection validation uses the current Hydrogen model metadata endpoint. Generation uses `POST https://generativelanguage.googleapis.com/v1beta/models/{selected-model}:generateContent`. Quota, billing, network and provider errors preserve the saved key and use fixed credential-safe messages.

Diagnostics retain elapsed time, selected/returned model, available token usage, response length and accepted chapter count. Thinking tokens are included in output totals. Invalid chapter errors expose the offending returned text so a model-output problem is visible; a response without any chapter pairs is shown as an error. This is separate from credential-safe API/network error handling. Non-streaming generation reports no time-to-first-output metric. The app does not claim to override Google's logging or retention practices.

## Validation and history

The latest complete candidate run passed 135 JavaScript checks and 57 signed Debug native cases, followed by a normal Debug rebuild and strict signature verification. Mocked Gemini checks cover every current model's request shape, the shared chapter prompt, output/version labels, visible parsing errors, duration preflight and credential preservation. No live generation was enabled in that run. See [the release checklist](release-1.24-readiness.md) for exact logs and pending user tests.

Earlier model choices, smoke tests, pricing snapshots and superseded validators are preserved in [the Gemini history](history/gemini-integration-history.md). They do not describe current defaults or parsing.

## References

- [API keys](https://ai.google.dev/gemini-api/docs/api-key)
- [GenerateContent request/response schema](https://ai.google.dev/api/generate-content)
- [Model aliases](https://ai.google.dev/gemini-api/docs/models#latest)
- [Thinking](https://ai.google.dev/gemini-api/docs/thinking)
- [Billing](https://ai.google.dev/gemini-api/docs/billing)
- [Pricing](https://ai.google.dev/gemini-api/docs/pricing)
- [API terms and data handling](https://ai.google.dev/gemini-api/terms)
