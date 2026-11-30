# Provider model catalogs

Version 1.24/build 10, November 29, 2026. Models, defaults, low reasoning and ordering are unchanged by the shared chapter-prompt/parser work. All providers use the same chapter instructions; [the workflow](generation-workflow.md) describes generation.

## Current choices

| Provider | Curated order | Default | Thinking/reasoning |
| --- | --- | --- | --- |
| ChatGPT | GPT-6.2 Sol, GPT-6.1 Terra, GPT-6 Luna | GPT-6 Luna | Explicit low for all three |
| Gemini | Gemini 4 Neon, Gemini 4 Hydrogen, Gemini Flash (latest) | Gemini 4 Hydrogen | Explicit LOW for all three |
| Grok | Grok 4.7, Grok 4.6, Grok 4.5, Grok 4.3 | Grok 4.7 | Explicit low for 4.7/4.6/4.5; provider default for 4.3 |

ChatGPT and Gemini use curated descending standard API cost order. Those reference prices determine ordering, not a separate API bill for Codex subscription requests. Grok retains version order and can discover additional compatible account models. Pricing is not fetched at runtime. Apple Intelligence precedes the selected cloud provider in Summary options when available.

Valid saved selections remain authoritative. Unsupported settings use the existing generic validation/default fallback. Do not add model/version migrations, retired-ID remapping or migration-specific branches/tests. The separate legacy-credential Keychain security procedure remains in scope for credentials only.

## ChatGPT/Codex

The active connection uses Codex device-code authorization and `https://chatgpt.com/backend-api/codex/responses`, not the public plan-usage API. Requests use the app's own identity, streaming SSE, `store: false` and explicit low reasoning for the curated models. Sampling parameters, tools and output-token overrides are omitted. See [ChatGPT integration](chatgpt-integration.md) for the parked official preview.

The companion merges its built-in models with this repository's [`model-catalog.json`](model-catalog.json) from `main`. Requests contain no transcript, video URL or provider token. The in-memory cache lasts one hour, with failed requests retried after 15 minutes. The native HTTP fetch bypasses URLSession's stale response cache. Local choices remain usable if the catalog is unavailable.

Remote IDs must use the supported `gpt-` shape and pass generic local validation. Catalog exclusions can hide retired entries, including built-in options in older clients. They do not map a saved setting to a replacement model. The picker does not filter by account, silently select another model or promise that every listed model is authorized for every ChatGPT plan/workspace. A successful generation request is needed to establish actual access; public API-key availability is not sufficient.

### Updating the repository catalog

1. Confirm the model ID and request compatibility from official documentation, then test through this app's Codex connection with an authorized account.
2. Add an `id` and clear `label` under `providers.openaiCodex.models`.
3. Use `enabled: false` to hide an entry temporarily. Catalog exclusions remove picker options without introducing settings remapping.
4. Update `updatedAt`, run appropriate checks and ship any required native request change before publishing its catalog entry to existing clients.
5. Publish only when authorized. Existing clients read the catalog from `main`, subject to the in-memory refresh interval.

The current format requires `providers.openaiCodex.models`; unknown fields are ignored. `enabled` defaults to true. See the JSON file for the authoritative IDs and exclusions.

## Grok

With a connected account, the companion requests `https://api.x.ai/v1/language-models`. It keeps `grok-*` models with text input/output and merges them with the built-in choices. Curated 4.7/4.6/4.5 aliases are represented once. Grok 4.20, Grok Build, Imagine and voice models are excluded. If discovery fails, the local fallback list remains available. See [Grok integration](grok-integration.md).

## Gemini

The built-in IDs are `gemini-4-neon`, `gemini-4-hydrogen` and `gemini-flash-latest`. Arbitrary Gemini IDs are rejected before URL construction. Flash is an alias; actual returned model versions appear in result notes. Neon/Hydrogen allow 65,536 combined thinking/output tokens; Flash allows 16,384. All three use the same LOW-thinking request policy and Developer API key connection. See [Gemini integration](gemini-integration.md).

## History and validation

Earlier price snapshots, model additions/removals and the temporary Sol 6.1 comparison are in [catalog history](history/model-catalog-history.md). The active catalog has three ChatGPT and three Gemini models, with no Sol 6.1, Gemini Flash-Lite or Argon choice. Carbon was not offered.

Current release validation evidence is 135 JavaScript checks and 57 signed Debug native cases, plus a successful Debug rebuild/signature check. These checks do not prove live account/model access. Exact evidence and remaining manual tests are in [the release checklist](release-1.24-readiness.md).
