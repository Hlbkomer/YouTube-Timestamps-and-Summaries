# Gemini integration (historical record)

Archived November 29, 2026. This preserves earlier decisions and validation evidence. Statements about the current build below refer to the stage recorded at the time. For active behavior, use [the current guide](../gemini-integration.md) and [the workflow](../generation-workflow.md).

Checked against Google's documentation on November 29, 2026.

## Connection and model

Gemini is an optional third provider for Chapters and Summary. The picker defaults to **Gemini 4 Hydrogen** (`gemini-4-hydrogen`) and also offers **Gemini 4 Neon** (`gemini-4-neon`) and **Gemini Flash (latest)** (`gemini-flash-latest`). All three use explicit `thinkingLevel: LOW`. Fresh or unsupported saved model settings use the existing generic provider-default fallback. Valid saved choices remain authoritative, including Flash latest. There is no model-specific settings migration or retired-ID remapping.

Google hot-swaps the optional Flash latest alias to its latest Flash release, which may be stable, preview, or experimental; pricing, quality, limits, and request compatibility can change without an app update. The app records Google's returned `modelVersion` as `providerModel` in diagnostics. New Chapters and Summary result notes use the actual returned version, for example `Gemini 4 Hydrogen` or `Gemini 3.8 Flash`, while Settings keeps `Gemini Flash (latest)`. Missing or blank returned versions fall back to the selected model label. Each cached result retains its stored label. Both Chapters and Summary can select any of the three independently. Summary lists Apple Intelligence first, followed by Gemini models in descending standard API cost order: Neon, Hydrogen, Flash latest. This curated order handles the unversioned Flash alias and keeps Hydrogen first when those two prices become equal. [Model naming and alias policy](https://ai.google.dev/gemini-api/docs/models#latest)

1. Open the companion app's **Optional Gemini API Connection** panel.
2. Choose **Open Google AI Studio** and create a current Gemini API key for your Google project.
3. Paste the key into **Gemini API key** and choose **Connect Gemini**.
4. After validation succeeds, select **Gemini** under **Generation Setup**.
5. Choose Gemini for Chapters and either Gemini or Apple Intelligence for Summary.

The key field is masked and cleared immediately after submission. While connected, the field is disabled and **Connect Gemini** is hidden. **Remove API Key** deletes the saved key from the shared macOS data-protection Keychain and enables entry of a new key. Native connection code also refuses to overwrite a saved key; removal must happen first. No developer-operated backend, command-line client, helper, or browser extension permission for Google is required.

## Subscription and billing

This is the official Gemini Developer API, not Gemini app subscription authentication. API requests use the user's Google project and quotas. Google AI Pro includes a $10 monthly Google Cloud credit benefit through Google Developer Program premium; activate and redeem it against the appropriate billing account. It can fund eligible Gemini API requests, but it does not grant unlimited API usage. [Google's benefit announcement](https://blog.google/innovation-and-ai/technology/developers-tools/gdp-premium-ai-pro-ultra/), [benefit eligibility](https://support.google.com/googleone/answer/14534406?hl=en)

Google's billing documentation says prepay accounts must first add funds before promotional Cloud credits can be consumed. The documented initial paid-tier prepayment is $5; billing setup depends on the account. Verify credit redemption, project billing, and quotas in Google AI Studio. The app's connection check validates API-key/model access without a billed generation (and accepts a concrete model name returned for the alias) and cannot certify available credit or inference quota. [Billing documentation](https://ai.google.dev/gemini-api/docs/billing)

The current `latest` alias must be priced using the model Google actually serves. For reference, at the initial pinned-model check, Gemini 3.8 Flash standard paid pricing is $0.75 per million input tokens and $3.75 per million output tokens (including thinking) through December 31, 2026, increasing to $1.50/$7.50 from January 1, 2027. Chapters and Summary are separate calls, so the transcript is input once for each generated result. Refer to Google's live pricing rather than treating these figures as fixed. [Pricing](https://ai.google.dev/gemini-api/docs/pricing)

Google prohibits third-party apps from reusing Gemini CLI or Antigravity OAuth access. The integration does not read their tokens, use Gemini browser cookies, or impersonate a Google client. Google's announced consumer Gemini CLI subscription transition took effect June 18, 2026. [Gemini CLI FAQ](https://geminicli.com/docs/resources/faq/), [Antigravity terms, section 6](https://antigravity.google/terms), [transition announcement](https://developers.googleblog.com/an-important-update-transitioning-gemini-cli-to-antigravity-cli/)

## Native implementation

- `Shared/GeminiAPIClient.swift`: shared Keychain credentials, model metadata validation, allowlisted request construction, HTTPS transport, response parsing, safe error messages, and usage metrics.
- `Shared/GeminiGenerationService.swift`: production Chapters and Summary generation. It compiles into both native targets so signed host tests exercise the same provider implementation as the extension.
- `Shared/ProviderTimestampText.swift`: the chapter parser shared by Gemini, ChatGPT and Grok. It normalizes common formatting, preserves model timestamp values and checks clock validity and actual video duration. No cue matching, snapping, title-length ceiling, sorting or duplicate removal remains.
- `Shared/GenerationSettings.swift`: provider/model options and normalization. The provider ID is `googleGemini`.
- `ViewController.swift`, `Resources/Script.js`, and `Main.html`: local key entry, connection status, and key removal. Saved credentials never return in app state.
- `SafariWebExtensionHandler.swift`, `background.js`, and `content-state.js`: native generation routing, capabilities, attribution, and provider errors.

Connection checks use `GET https://generativelanguage.googleapis.com/v1beta/models/gemini-4-hydrogen`. Generation uses `POST https://generativelanguage.googleapis.com/v1beta/models/{selected-model}:generateContent` with `x-goog-api-key` header authentication. Keys never appear in URLs. The default ephemeral URLSession refuses redirects. [API key documentation](https://ai.google.dev/gemini-api/docs/api-key), [REST request/response schema](https://ai.google.dev/api/generate-content)

Generation sends a system instruction and one transcript prompt. Summary reuses the exact production `ProviderSummaryPromptBuilder` contract; the WebExtension removes timestamps for selected-provider Summary requests as before. Chapters keep bracketed transcript times. Gemini uses `Shared/ProviderChapterPrompt.swift`, the same system instruction and chapter prompt as ChatGPT and Grok. It requests plain timestamp-title lines grounded in the transcript, with the previous ChatGPT/Grok wording. The Gemini-only exact-copy and extra formatting instructions are removed. If the model adds Markdown or changes clock padding, the shared parser normalizes the formatting without changing the numeric timestamp. All three providers retain clock/title pairs within the actual video duration. Times do not need to match transcript cues. Missing/non-finite/nonpositive duration stops generation before a paid request, with a retry message. The last transcript cue is not a substitute for video duration. No chapter-count or title-length limit, sorting or duplicate removal is applied. See [the generation workflow](../generation-workflow.md). No video upload, web search, tools, chat history, or automatic billed retry is added.

The request leaves candidate count at its default of one, allows up to 65,536 output tokens for Neon/Hydrogen and 16,384 for Flash (including thinking), uses `thinkingConfig: {thinkingLevel: "LOW", includeThoughts: false}`, and leaves sampling parameters at Google's defaults. Only a completed `STOP` candidate with visible text succeeds. Thought parts, empty responses, blocked responses, and truncated/incomplete results are not rendered or cached as successful output. [Thinking configuration](https://ai.google.dev/gemini-api/docs/thinking)

Diagnostics include elapsed time and Google's available usage metadata. After a completed API response, resolved model, response-text length, usage, and accepted chapter count are retained. If chapter parsing fails, the accepted count is zero and the error includes the original offending model-output line so the problem is visible. Complete raw responses are not otherwise added to diagnostic payloads; transport/API errors still use fixed credential-safe messages. Output tokens include both visible candidate tokens and thinking tokens, matching the existing provider diagnostic convention. Because generation is non-streaming, no time-to-first-output metric is claimed. Quota, billing, transient network, and provider errors preserve the stored key. Raw provider/network error text is not passed to the page because it may echo credentials. Google's project-level logging, API data terms, and account settings govern provider-side handling; this implementation does not promise zero retention.

## Verification history

The entries below record the models, defaults, and validation at the time of each change. The current catalog is listed above.

Implementation verification on October 18, 2026: 109 JavaScript tests and 42 signed Debug native tests passed, with no Swift compiler errors or warnings. The Gemini suite includes eight deterministic tests and an opt-in real-key smoke test whose network body was disabled for this run. The Debug companion's masked entry, connection buttons, and existing provider settings were inspected visually. The initial run did not make live Gemini API calls. Safari Gemini generation remains a separate manual verification.

A later explicitly authorized live run on the same date passed both production paths using the saved Keychain key and synthetic solar-energy transcript. The signed Debug Gemini suite passed all nine cases, with the live flag enabled. Provider options are sorted alphabetically by their displayed label; the Debug menu was verified as ChatGPT / Codex, Gemini, Grok (SuperGrok).

| Live path | Elapsed | Input tokens | Output tokens | Total tokens |
| --- | ---: | ---: | ---: | ---: |
| Chapters | 2,060 ms | 252 | 49 | 301 |
| Summary | 2,799 ms | 149 | 197 | 346 |

Chapters returned six supplied transcript times, covering introduction, photovoltaic cells, inverters, battery storage, roof evaluation, and conclusion. Summary covered generation, power conversion, storage, and installation. Both requests used `gemini-3.8-flash` with low thinking. These are small synthetic smoke checks, not a representative long-video quality or latency benchmark. The test did not change saved provider/model settings or expose the API key. Generated text and metrics are retained in the Xcode result attachments.

The follow-up switched to the official `gemini-flash-latest` alias at the user's request, retaining low thinking and adding resolved-model diagnostics. All 42 signed Debug tests and 109 JavaScript tests passed. Two real alias requests also passed and both returned `modelVersion: gemini-3.8-flash`:

| Alias request | Resolved model | Elapsed | Input tokens | Output tokens | Total tokens |
| --- | --- | ---: | ---: | ---: | ---: |
| Chapters | `gemini-3.8-flash` | 2,245 ms | 252 | 62 | 314 |
| Summary | `gemini-3.8-flash` | 2,412 ms | 149 | 158 | 307 |

The initial pinned 3.8 timings above remain historical evidence. The alias can resolve differently later; these measurements are small synthetic smoke checks, not a long-video benchmark.

Run JavaScript regression checks:

```sh
node --test tests/js/*.test.cjs
```

Run the signed Debug native suite, including deterministic Gemini HTTP fixtures and isolated test Keychain items:

```sh
xcodebuild test \
  -project 'YouTube Timestamps and Summaries.xcodeproj' \
  -scheme 'YouTube Timestamps and Summaries' \
  -configuration Debug \
  -destination 'platform=macOS' \
  -only-testing:'YouTube Timestamps and SummariesTests'
```

Tests cover provider normalization/routing, per-model thinking requests, credential exclusion from URLs and status, invalid keys, rejection of overwrites until the saved key is removed, removal and reconnection, shared production prompts, grounded timestamps, token accounting, blocked/truncated responses, and quota failures preserving credentials.

After connecting a real key in the companion app, this opt-in test makes two small billed calls over a synthetic solar-energy transcript and records output/metrics as Xcode attachments. It uses the existing Keychain key without exporting it and does not change saved provider/model settings:

```sh
TEST_RUNNER_YTS_GEMINI_SMOKE=1 xcodebuild test \
  -project 'YouTube Timestamps and Summaries.xcodeproj' \
  -scheme 'YouTube Timestamps and Summaries' \
  -configuration Debug \
  -destination 'platform=macOS' \
  -only-testing:'YouTube Timestamps and SummariesTests/GeminiTests/liveGeminiChaptersAndSummarySmoke'
```

The `TEST_RUNNER_` prefix forwards the opt-in flag to the signed host. Normal test runs do not make real Gemini calls. Final Safari verification should confirm Chapters/Summary attribution, seeking on a generated chapter, cached results, key removal, and Apple Intelligence Summary selection with Gemini as the chapter provider. Use the normal signed Debug host per `AGENTS.md` and `RELEASING.md`.


## Alternative models assessed: October 18, 2026

This assessment initially kept Flash latest as the only selectable model. After the user requested both alternatives, Flash-Lite and Argon were added with explicit low thinking; Flash latest remains the default. No settings migrations were added.

For the user's comparison, prioritize **Gemini 3.5 Flash-Lite** (`gemini-3.5-flash-lite`): Google positions it for low latency, document parsing, and lower API costs. Test chapter boundaries, timestamp grounding, and summary completeness against Flash using the same transcripts. Faster and cheaper operation is the reason to evaluate it; output quality in this app has not been measured. [Model documentation](https://ai.google.dev/gemini-api/docs/models/gemini-3.5-flash-lite)

**Gemini 4 Argon** (`gemini-4-argon`) is a possible quality comparison for difficult, dense transcripts. Google positions it for deeper reasoning, so an improvement for our short chapter/summary outputs is a hypothesis, not an established result. It supports low thinking; the app uses a 32,768-token output ceiling because Google recommends at least that much room for existing apps. It requires paid API access and is not included in Google AI Pro subscription access. [Model documentation](https://ai.google.dev/gemini-api/docs/latest-model)

Standard API prices per million tokens, excluding caching/tools, checked on October 18:

| Model | Input | Output, including thinking |
| --- | --- | --- |
| Gemini 3.5 Flash-Lite | $0.30 | $2.50 |
| Gemini 3.8 Flash (current Flash latest resolution) | $0.75 | $3.75 |
| Gemini 4 Argon | $2.00 | $10.00 |

Flash introductory pricing ends December 31, 2026, then becomes $1.50/$7.50. Argon introductory pricing ends November 30, 2026, then becomes $4/$20. Alias pricing follows the resolved model. [Google pricing](https://ai.google.dev/gemini-api/docs/pricing)

## Timeline and provider-label verification: October 18, 2026

The displayed provider name is now `Gemini`, retaining the `googleGemini` internal identifier. The integrated sidebar hides Timeline while preserving Transcript. Automated checks passed: 110 JavaScript tests, including repeated/localized Timeline replacement and cleanup restoration, and 42 signed Debug native tests. No live provider calls were made for these presentation changes.


The low-thinking configuration for Lite is supported even though Google defaults Lite to minimal. Argon defaults to medium; our explicit low setting favors responsiveness for transcript summaries and chapters. [Thinking levels](https://ai.google.dev/gemini-api/docs/generate-content/thinking), [Argon guidance](https://ai.google.dev/gemini-api/docs/latest-model).


## Three-model verification: October 18, 2026

The signed Debug build passed 110 JavaScript tests and 42 native test cases (46 runs including parameterized Flash/Lite/Argon request and production-service checks). Offline coverage verifies each model endpoint, explicit LOW thinking, Argon's larger output ceiling, shared production prompts, timestamp grounding, returned model diagnostics, and credential preservation after quota errors. The built app's Summary menu was inspected and shows Apple Intelligence, Gemini 4 Argon, Gemini Flash (latest), then Gemini 3.5 Flash-Lite. Flash latest remained selected for Chapters and Summary. No live generation was performed for Lite or Argon; the user will compare those outputs.


## Flash-Lite thinking adjustment: October 18, 2026

Flash-Lite briefly used medium thinking at the user's request. After testing, the user requested low again: the current configuration is explicit LOW for every Gemini model, for both Chapters and Summary. The native request and diagnostic `reasoningEffort` share the `GenerationSettings.geminiThinkingLevel` constant so recorded effort matches the API payload. The temporary per-model branch was removed. No settings migration or additional UI preference was introduced.


## Chapter-format regression: October 18, 2026

A report of repeated `Gemini did not return usable timestamps` on video `ri4yr-2qBc8` exposed the strict formatting boundary. A synthetic regression reproduces rejection of bracketed/bulleted Markdown and equivalent clock spellings, and verifies Gemini-only normalization while preserving exact source-cue grounding and Grok behavior. The original failed model response was unavailable, and the public transcript export could not retrieve this freshly uploaded video, so this does not establish which formatting appeared in that specific response. A retry on the updated Debug build remains the real-video confirmation. No live Gemini calls were made for this investigation.


## Hydrogen support: November 13, 2026

Added **Gemini 4 Hydrogen** (`gemini-4-hydrogen`) as an independent Chapters and Summary choice, alongside the existing models. Flash latest remains the default. Hydrogen uses the shared explicit LOW thinking setting and a 65,536-token ceiling covering reasoning and output, as recommended by Google's [Hydrogen compatibility guide](https://aistudio.google.com/docs/whats-new-gemini-4-hydrogen#setting-output-token-limits). Argon retains 32,768; Flash and Flash-Lite retain 16,384. No settings migration or saved-selection rewrite was added.

Validation passed: 122 JavaScript checks and 44 signed Debug native test cases across 50 runs. Existing request, response-label, timestamp-grounding and quota-error tests cover Hydrogen with mocked API responses. Both host and extension binaries contain the new model, and strict signature verification passed. Live chapter quality, summary quality, latency and project access are left for user testing.


The user confirmed Hydrogen works. At the user's request, both Gemini pickers now sort by descending standard API cost: Argon, Hydrogen, Flash latest, Flash-Lite. Apple Intelligence remains first in Summary. This replaces newest-first Gemini sorting. The order was checked against [Google's pricing](https://aistudio.google.com/docs/pricing) on November 13, 2026; it is curated rather than fetched at runtime. Flash latest remains the default, and saved selections are preserved.

The descending direction follows the user's explicit preference. Research reviewed on November 13 does not establish a universally more intuitive direction for AI model pickers. [Baymard's shopping usability research](https://baymard.com/research-articles/essential-sort-types) observed low-to-high used more often, with high-to-low also used for larger budgets or as a quality proxy. [Speero's pricing-table experiment](https://speero.com/post/pricing-page-optimization-how-to-order-pricing-plans-original-research) found that expensive-first layouts increased selection of expensive plans; that measures choice effects, not which order users find more intuitive.

The descending-order update passed all 15 Settings JavaScript checks and 11 signed Debug Gemini test cases across 17 runs. Strict app signature verification passed. These checks used mocked responses and made no paid generation calls.

## Neon support: November 29, 2026

Added **Gemini 4 Neon** (`gemini-4-neon`) for both Chapters and Summary. It uses the existing API-key connection and `generateContent` request, explicit LOW thinking, and a 65,536-token combined thinking/output ceiling. Returned model versions appear as `Gemini 4 Neon` in result notes, including any version suffix. Flash latest remains the default, and all valid saved selections are preserved. No settings migrations were added. [Neon API compatibility and output limits](https://aistudio.google.com/docs/whats-new-gemini-4-neon)

Neon's standard rates are $3 input and $15 output per million tokens. Argon's introductory $2/$10 rates become $4/$20 on December 1, 2026. Both menus account for that transition at a UTC boundary when they refresh, so their order remains most expensive to least. The app does not fetch pricing at runtime. [Google pricing](https://aistudio.google.com/docs/pricing)

Validation for the November 29 update: 122 JavaScript checks and 45 signed Debug native test cases across 53 runs passed. Neon shares the mocked production Chapters/Summary checks for explicit LOW thinking, grounded cue times, actual-version result labels, shared prompts, and quota errors preserving credentials. Both menu orders are checked before and at the Argon price boundary. Strict app signature verification passed. No live generation calls were made.

## Gemini catalog simplification: November 29, 2026

At the user's request, removed Flash-Lite and Argon and changed the provider default to Hydrogen. Carbon was never offered. The current choices are Neon, Hydrogen (default), and Flash latest, all with explicit LOW thinking and in descending cost order. Valid saved choices remain authoritative; unsupported values use the existing generic default fallback. No per-model migrations, retired-ID remapping, or retired-model compatibility branches/tests were added. Removed the obsolete Argon price-transition sorting and its date-dependent tests. Connection validation now checks Hydrogen model metadata and reports the current default's label if access cannot be confirmed.

Validation after simplifying the catalog: all 122 JavaScript checks and 45 signed Debug native test cases (49 runs) passed. After updating the connection error label, the Gemini suite passed again (12 cases, 16 runs), and strict app signature verification passed. Checks cover Hydrogen defaults for both generation paths, preserved supported choices, cost ordering, all remaining models' LOW requests, and Hydrogen metadata validation. No live generation calls were made.


## Superseded timestamp alignment: November 29, 2026

Gemini initially reused Grok's exact-cue validator. ChatGPT had an independent, older validator that could align nearby timestamps within 20 seconds. The stricter Gemini policy was an implementation choice to reject invented times, not a Google API requirement. The October formatting fix broadened presentation handling while leaving that exact-cue policy intact.

At the user's request, Gemini and ChatGPT now call the same `ProviderTimestampText.aligned` implementation. A generated `02:31` can align to transcript cue `02:30` instead of being dropped. The shared parser accepts timestamp-title lines, bracket/list/Markdown variants and a timestamp followed by its title on the next line. Equal-distance cues choose the earlier time. The existing ChatGPT 20-second alignment tolerance, last-cue-plus-10-second bound, 120-character title ceiling, chronological order and duplicate removal apply to both. Accepted timestamps always come from the transcript. Grok and the public Shared chapter schema are unchanged.

This removes one possible source of differing chapter counts; it does not establish why a particular earlier Gemini result had fewer chapters. Models still choose their own topic boundaries. No prompt target count, generation quota, thinking setting or saved-model migration is introduced.

Validation: 134 JavaScript checks and 55 signed Debug native cases (59 runs) passed with mocked provider responses. No paid generation was run.


## Current parsing policy: November 29, 2026

After reviewing the original validators, the user requested simpler parsing for every provider. `ProviderTimestampText.parsed` now preserves model timestamps and checks valid clocks and the actual video duration. This supersedes both Grok's exact-cue policy and the temporary Gemini/ChatGPT alignment policy above. The change is about parsing model output, not altering the model's topic choices. The model still receives the existing transcript-based format/grounding instructions. The background forwards duration to all three native provider services; each checks its availability before generation. Shared chapter library validation and summary generation are unchanged. The full path and examples are in [the generation workflow](../generation-workflow.md).

Current-policy validation: 135 JavaScript checks and 56 signed Debug native cases passed, followed by a normal signed Debug rebuild and strict signature verification. No live generation was enabled.


## Visible chapter errors: November 29, 2026

The user rejected silently dropping invalid timestamp rows. All three providers now report a parsing error containing the offending returned line instead of saving the remaining rows as a successful partial result. Invalid clocks, missing titles and times beyond the actual video duration stay visible. Model times are never repaired automatically. Chapters remain plain timestamp/title rows; tolerant parsing of incidental model Markdown does not render chapter bullets. Existing prompts are unchanged pending review. The workflow document records the current behavior.


## One chapter prompt for all providers: November 29, 2026

At the user's request, Gemini now uses the previous ChatGPT/Grok chapter prompt without additional rules. All three providers call `Shared/ProviderChapterPrompt.swift` for the system instruction and language-aware transcript prompt, preventing provider-specific copies from diverging. Gemini's separate exact-cue-copy and no-bullets/Markdown instructions are removed. The shared prompt still requests plain timestamp/title output. Parsing, visible invalid-output errors, summaries, models and thinking settings are unchanged. The exact current prompt appears in [the workflow](../generation-workflow.md).
