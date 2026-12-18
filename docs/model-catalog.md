# Provider model catalogs

The companion app and Safari extension share model validation and a cached catalog. [The generation workflow](generation-workflow.md) describes how each request uses its selected model.

## Current choices

| Provider | Curated order | Default | Thinking/reasoning |
| --- | --- | --- | --- |
| ChatGPT | GPT-6.2 Sol, GPT-6.1 Terra, GPT-6 Luna | GPT-6 Luna | Explicit low for all three |
| Gemini | Gemini 4 Neon, Gemini Helium, Gemini Flash (latest) | Gemini Helium | Explicit LOW for all three |
| Grok | Grok 4.7, Grok 4.6, Grok 4.5, Grok 4.3 | Grok 4.7 | Explicit low for 4.7/4.6/4.5; provider default for 4.3 |

ChatGPT and Gemini use curated descending standard API cost order. Those reference prices determine ordering, not a separate API bill for Codex subscription requests. Grok retains version order and can discover additional compatible account models. Pricing is not fetched at runtime. Apple Intelligence precedes the selected cloud provider in Summary options when available.

Valid saved selections remain authoritative. Unsupported settings use the existing generic validation/default fallback. Do not add model/version migrations, retired-ID remapping or migration-specific branches/tests. The separate legacy-credential Keychain security procedure remains in scope for credentials only.

## ChatGPT/Codex

The active connection uses Codex device-code authorization and `https://chatgpt.com/backend-api/codex/responses`, not the public plan-usage API. Requests use the app's own identity, streaming SSE, `store: false` and explicit low reasoning for the curated models. Sampling parameters, tools and output-token overrides are omitted. See [ChatGPT integration](chatgpt-integration.md) for the parked official preview.

### Shared catalog

Both targets share the last valid copy of [`model-catalog.json`](model-catalog.json) from the app group. They use built-in choices when the catalog's `updatedAt` date predates the built-in catalog. The app refreshes the public file from `main` after one hour and retries failed refreshes after 15 minutes. The extension can start a job using the local catalog. Built-in models also fill gaps for providers with no remote entries. Catalog requests contain only the public catalog URL and ordinary HTTP headers.

The JSON uses `version: 1`. Each provider supplies its models as `id` and `label` pairs in display order for ChatGPT and Gemini. Grok keeps version order and adds compatible discovered models. `defaultModelID` optionally selects an eligible default, `reasoningEffort: "low"` sets a verified request option, and Gemini entries include `maxOutputTokens`. `enabled: false` and catalog exclusions hide picker choices. `unsupportedModelIDs` makes a choice ineligible for generation and uses the generic settings fallback. A still-valid saved choice can remain visible even if it is hidden for new selections.

The ChatGPT list is curated. Model access depends on the connected Codex account and plan. A completed request establishes access for the tested account. Public API-key availability alone cannot establish Codex access.

### Adding a model

1. Verify the exact ID, text generation support, and request options in the provider documentation. For Gemini, confirm the output ceiling in the model metadata.
2. Update the JSON entry and its `updatedAt` date. If the built-in list changes too, update its catalog date to match. Keep the existing default unless testing supports a deliberate change.
3. Use a short timestamped transcript to check both production Chapters and Summary. With authorization for live requests, check the connected account's access, returned model, effort, and elapsed time. The existing diagnostics record these when reported.
4. Publish the catalog when authorized. A new request format requires an app update before enabling that model for existing clients.

## Grok

With a connected account, the companion requests `https://api.x.ai/v1/language-models`. It keeps `grok-*` models with text input/output and merges them with the built-in choices. Curated 4.7/4.6/4.5 aliases are represented once. Grok 4.20, Grok Build, Imagine and voice models are excluded. If discovery fails, the local fallback list remains available. See [Grok integration](grok-integration.md).

## Gemini

The built-in IDs are `gemini-4-neon`, `gemini-helium` and `gemini-flash-latest`. The shared catalog can add compatible models with verified request limits. Flash is a rolling alias. The result uses the version Google reports. Setup checks the key against the models list and accepts a compatible `generateContent` model. See [Gemini integration](gemini-integration.md).

## History and validation

Earlier price snapshots, model additions/removals and the temporary Sol 6.1 comparison are in [catalog history](history/model-catalog-history.md). The active catalog has three ChatGPT and three Gemini models, with no Sol 6.1, Gemini Flash-Lite or Argon choice. Carbon was not offered.

The [1.26 release record](release-1.26-readiness.md) records catalog validation, signed Debug tests and package checks. Account-specific model access is verified when an authenticated request completes.
