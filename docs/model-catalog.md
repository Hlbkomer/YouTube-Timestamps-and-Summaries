# Provider Model Catalogs

The companion app keeps its provider model pickers current through two deliberately different paths. The Safari extension still validates every saved selection locally, so a catalog refresh is never required to generate with a previously selected supported model.

## Grok

When a Grok account is connected, the companion app requests the account-scoped catalog from xAI's `https://api.x.ai/v1/language-models` endpoint. It keeps only `grok-*` entries that accept text input and return text output, then merges them with the built-in Grok 4.7, Grok 4.6, Grok 4.5, and Grok 4.3 fallback choices. Provider aliases such as `grok-4.7-latest`, `grok-4.6-latest`, and `grok-4.5-latest` are represented by their curated choices instead of appearing as duplicates. The final Grok picker is sorted by model version from highest to lowest rather than relying on xAI's response order. Grok 4.7 is the default; Grok 4.7, Grok 4.6, and Grok 4.5 always use explicit low reasoning.

Grok 4.20, Grok Build, Imagine, and voice models are excluded because they are not suitable choices for transcript timestamps and summaries. A saved excluded model is normalized to Grok 4.7 when settings load. If xAI's catalog cannot be reached, the static fallback remains available.

## ChatGPT / Codex

The ChatGPT integration uses the user's ChatGPT/Codex OAuth session and the Codex Responses backend. It does not use the public OpenAI API model-list endpoint, so the app cannot safely infer which ChatGPT model IDs the account can use from a public API response.

Instead, the companion app starts with a curated local fallback list and retrieves this repository's [`model-catalog.json`](model-catalog.json) from the `main` branch. The remote catalog is cached in memory for one hour. Failed requests are retried after 15 minutes, and the local fallback list remains usable while a request fails. The catalog request contains no transcript, video URL, or provider sign-in token.

The picker offers **GPT-6.2 Sol** (`gpt-6.2-sol`), **GPT-6.1 Terra** (`gpt-6.1-terra`), and **GPT-6 Luna** (`gpt-6-luna`, the default). All three are available for Chapters and Summary independently and send explicit `reasoning: {"effort": "low"}` through the Codex Responses backend. The app sends no temperature, top_p, logprobs, or output-token limit. Both pickers use descending standard API cost, with newer versions first for equal rates: 6.2 Sol, 6.1 Terra, Luna. As checked on November 29, 2026, standard short-context API rates per million input/output tokens are $2/$10 for Sol, $1/$5 for Terra, and $0.10/$0.50 for Luna. These rates establish a consistent ordering; this app's ChatGPT subscription connection uses the account's own usage allowance rather than API-key billing. [OpenAI pricing](https://developers.openai.com/api/docs/pricing)

The additions are implemented locally with explicit low reasoning. On November 29, all 122 JavaScript checks and 45 signed Debug native test cases (53 runs) passed, including new-model settings, catalog entries, reasoning policy, and picker ordering. Availability is documented by OpenAI, but this update has not made live requests through the app's ChatGPT/Codex connection.

GPT-6 Luna is the default ChatGPT model when there is no valid saved selection, including fresh installs and reset settings. Valid saved model choices remain authoritative. Every retired OpenAI ID (GPT-6.1 Sol, GPT-6 Astra, the GPT-5.x family including 5.6 Sol/Terra/Luna, GPT-4.x, GPT-3.x) and any non-`gpt-` or empty value is unsupported, so saved settings with those IDs fall back to GPT-6 Luna; for Summary the fallback is the Chapters model. All of them are listed in the catalog's `excludedModelIDs` so refreshed builds stop offering them as fallback choices.

This app still sends requests through the separate Codex backend (ChatGPT OAuth), not the public OpenAI API, so the public API names and availability are the authority for the IDs but a representative request against the Codex endpoint is required before relying on them. Future `gpt-*` IDs added through the remote catalog (other than retired prefixes) are still accepted.

### Updating `model-catalog.json`

1. Confirm the model ID and intended availability from OpenAI's official documentation and with the ChatGPT/Codex backend used by this app. Do not assume a public API alias is accepted by that backend.
2. Add the model to the `openaiCodex.models` array with an `id` beginning with `gpt-` and a clear picker `label`.
3. Set `enabled` to `false` to temporarily retain an entry without showing it. Use `excludedModelIDs` or `excludedModelIDPrefixes` to remove matching built-in fallback options.
4. Update `updatedAt` and run the macOS test suite. If the new model needs a request-policy change, ship that native change before publishing the catalog to existing app builds. Merge the catalog into `main` only when publication is authorized.

The catalog must be on `main` before existing app builds can receive it. They load it the next time the companion app refreshes its state, subject to the one-hour in-memory cache. New `gpt-*` choices are intentionally preserved by settings validation so app releases do not normalize a catalog-added model away.

## Catalog Format

```json
{
  "version": 1,
  "updatedAt": "YYYY-MM-DD",
  "providers": {
    "openaiCodex": {
      "models": [
        { "id": "gpt-6.2-sol", "label": "GPT-6.2 Sol" },
        { "id": "gpt-6.1-terra", "label": "GPT-6.1 Terra" },
        { "id": "gpt-6-luna", "label": "GPT-6 Luna" }
      ],
      "excludedModelIDs": ["gpt-6.1-sol", "gpt-6-astra", "gpt-5.6", "gpt-5.5"],
      "excludedModelIDPrefixes": []
    }
  }
}
```

`version` documents the file format. The current app requires `providers.openaiCodex.models`; unknown fields are ignored. Each model needs an `id` and `label`; `enabled` is optional and defaults to `true`. Keeping retired IDs in `excludedModelIDs` also removes them from the static fallback list in older app builds after they refresh the catalog.


## Gemini and Summary ordering

The Gemini catalog contains **Gemini 4 Neon** (`gemini-4-neon`), **Gemini 4 Hydrogen** (`gemini-4-hydrogen`, default), and **Gemini Flash latest** (`gemini-flash-latest`). All three use explicit low thinking for Chapters and Summary. Neon and Hydrogen have a 65,536-token output ceiling; Flash has 16,384. All use the existing `generateContent` endpoint and API key. The connection check validates access to the current Hydrogen default without billed generation. Arbitrary Gemini IDs are rejected; unsupported settings use the existing generic default fallback without model-specific migrations.

Both Gemini pickers use descending standard API cost: Neon, Hydrogen, Flash latest. Pricing is curated from [Google's pricing documentation](https://aistudio.google.com/docs/pricing), checked November 29, 2026, rather than fetched at runtime. The Flash alias has no numeric version to sort; equal-priced Hydrogen and Flash remain in that order. The provider default is Hydrogen for fresh or unsupported settings. Valid saved choices, including Flash latest, remain authoritative. Flash-Lite and Argon were removed at the user's request; Carbon was never offered. No retired-ID remapping or migration code is retained.

Summary groups follow provider names alphabetically: Apple Intelligence, when available, precedes the selected cloud provider. Within ChatGPT and Gemini, both menus use the curated cost order above. Unpriced future ChatGPT catalog additions follow the curated models, sorted by version. Grok retains its existing version ordering. Reordering options does not change the selected Summary or Chapters model.

## ChatGPT catalog simplification: November 29, 2026

Removed GPT-6.1 Sol from the built-in and repository catalogs at the user's request. The remaining choices are GPT-6.2 Sol, GPT-6.1 Terra, and GPT-6 Luna, in descending standard API cost order, all with explicit low reasoning. Luna remains the default. The existing unsupported-model validation rejects the removed choice, including entries returned by an older remote catalog; unsupported saved settings use the existing generic fallback. No replacement mapping, settings migration, or migration-specific test was added. Valid saved choices remain authoritative. Historical comparison fixtures keep their original model, while the separate opt-in current-model smoke check targets GPT-6.2 Sol.

Validation after removing GPT-6.1 Sol: 122 JavaScript checks and 45 signed Debug native test cases (49 runs) passed. Coverage verifies the three current catalog choices, preserved Luna default, independent Chapters/Summary selections, explicit low reasoning, and descending cost order. Strict app signature verification passed. No live generation calls were made.
