# Codex model-access rejection: November 29, 2026

Investigation history. The active build uses Codex device-code sign-in with this app's own identity; the official plan-usage preview is parked. Use [the current connection guide](chatgpt-integration.md) and [release checklist](release-1.24-readiness.md) for current behavior. Earlier model/header experiments below are not current instructions.

The user reported `The 'gpt-6.2-sol' model is not supported when using Codex with a ChatGPT account.` GPT-6.1 Terra returned the same message. Availability in the official Codex app has not yet been confirmed by the user.

## Evidence

- Our production and opt-in comparison requests used `codex_cli_rs/0.0.0` as User-Agent, omitted the `version` header, and requested JSON despite consuming an SSE response stream.
- OpenAI's [official HTTP client](https://github.com/openai/codex/blob/main/codex-rs/login/src/auth/default_client.rs) includes its build version in User-Agent. Its [provider configuration](https://github.com/openai/codex/blob/main/codex-rs/model-provider-info/src/lib.rs) sends a matching `version` header.
- The [official model catalog](https://github.com/openai/codex/blob/main/codex-rs/models-manager/models.json) lists a minimum client version of 0.166.0 for GPT-6.2 Sol and 0.153.0 for GPT-6.1 Terra. The latest stable CLI release at review time was [rust-v0.172.0](https://github.com/openai/codex/releases/tag/rust-v0.172.0).
- [Official availability guidance](https://learn.chatgpt.com/docs/pricing#feature-availability) lists both models for eligible ChatGPT plans and clients, with workspace controls applying where relevant. Public availability does not prove access through this app's particular account/connection.

The metadata mismatch is an app-side compatibility defect and a plausible cause of the rejection. It does not establish the server's reason for this specific account. No authenticated model-catalog request or live generation was made during this investigation. No claim is made that the account is ineligible or that changing metadata grants model access.

## Earlier Debug candidate (superseded)

`CodexRequestHeaders` centralizes the Responses compatibility version (0.172.0), matching User-Agent/version values, the existing originator, and `Accept: text/event-stream`. The User-Agent suffix identifies this app and its actual bundle version. Production Chapters and Summary use the shared request boundary; the separate opt-in smoke/comparison client uses the same headers. Authentication, selected models, low reasoning, prompts, defaults, and settings are unchanged. No model-specific migrations or fallback retries were added.

This candidate has not been published to GitHub or packaged as a Release. Live retry in our app and the user's comparison with official Codex are required to establish whether it resolves the rejection.

## Offline validation

All 122 JavaScript checks and 46 signed Debug native test cases (50 runs) passed. The new request regression verifies matching version/User-Agent values, the SSE Accept header, and unchanged authentication/account headers. The existing shared-boundary regression verifies that production generation uses the metadata helper and the explicit-low reasoning policy. Strict app signature verification passed. No live provider call was enabled.

## User comparison and restored model

The user reports that their official Codex picker shows GPT-6.1 Sol but not GPT-6.2 Sol. GPT-6.1 Sol is restored in the local Debug build for comparison, alongside 6.2 Sol, Terra, and the unchanged Luna default. All use explicit low reasoning. This establishes a client/account catalog difference, not whether the version-metadata candidate resolves it. The repository model catalog must also stop excluding 6.1 for it to appear in the new Debug build. Only that catalog update is intended for publication at this stage; the compatibility code remains local pending live retry.

The catalog-only restoration was published as commit `cd00cb5` and the live raw catalog was verified to contain 6.2 Sol, 6.1 Sol, Terra, and Luna, with no 6.1 Sol exclusion. The local companion catalog fetch now bypasses URLSession's response cache while retaining the existing actor cache TTL, so reopening the companion does not reuse an older cached exclusion. All 122 JavaScript checks and 46 signed Debug native cases (50 runs) passed, followed by a successful final Debug rebuild and strict signature verification. No live generation was performed. The 1.23 release ZIP was not replaced.

## Final scope

The user subsequently confirmed that only Luna works through their account and noted special education access. The exact account restriction is unverified. They requested no account-based filtering and removal of Sol 6.1 again. The final picker remains 6.2 Sol, 6.1 Terra, and Luna (default), all with low reasoning and descending cost order. No account-specific workaround, automatic fallback retry, or model migration is introduced. The existing request settings match the documented low-reasoning parameter constraints; account access remains separate from request correctness.

The final three-model catalog was published separately as commit `2e4b7db`. The compatibility code remains local, and the 1.23 release ZIP remains unchanged. The final signed Debug run passed all 122 JavaScript checks and 46 native cases (50 runs), with strict signature verification. No live generation or account-based filtering was performed.

## App identity (active again after rollback)

At the user's request, replaced the CLI compatibility identity with this app's own identity:

- `User-Agent: TimestampsSummariesForYT/<actual bundle version>`
- `originator: TimestampsSummariesForYT`
- No separate Codex CLI `version` header.
- `Accept: text/event-stream` and `Content-Type: application/json`.

The same helper is used by production Chapters/Summary and opt-in comparison requests. Authentication, endpoint, account header, models, explicit low reasoning, prompts, settings, and defaults are unchanged. No residency handling, account filtering, helper process, or additional retry was added. No push or Release packaging is authorized for this candidate.

Hermes' [direct header helper](https://github.com/NousResearch/hermes-agent/blob/34693d62df601d399c7de5c9d18ccd437bd7f319/agent/codex_headers.py#L39-L83) uses its own HermesAgent User-Agent and hermes-agent originator for OpenAI's endpoint, and does not add a separate CLI version header in that helper. This supersedes our earlier inference that copying a CLI version was required for a third-party client.

### Official guidance and its scope

OpenAI's [Sign in with ChatGPT app-server guide](https://developers.openai.com/siwc/token-sharing-open-source/codex-app-server) says to use a stable app name for request originator attribution and the app's own version in User-Agent. That supports the identity principle; it does not certify this app's existing legacy backend route.

The broader [open-source Sign in with ChatGPT flow](https://developers.openai.com/siwc/token-sharing-open-source) registers the app through dynamic OAuth registration and requests permission to use the user's plan. Its [inference guide](https://developers.openai.com/siwc/token-sharing-open-source/models-and-inference) explicitly directs that flow to `https://api.openai.com/v1/responses`, rather than ChatGPT backend-api endpoints. Our existing fixed Codex client-ID/device-login flow and backend-api endpoint have not been changed in this candidate. Moving to that documented flow is a separate authorization/integration project; changing headers alone does not implement it, and current Codex tokens must not be assumed usable with the public API.

Current identity candidate validation: 122 JavaScript checks and 46 signed Debug native cases (50 runs) passed. The header regression starts with stale CLI identity/version fields and verifies replacement with the app's own identity, removal of the CLI version, correct SSE content negotiation, and preservation of authentication/account headers. Strict signature verification passed. No live generation, git commit, push, or release packaging was performed for this identity change.

## Official ChatGPT integration

The user confirmed that the App Store edition is also free and authorized the official open-source/local-app integration. The new Debug implementation replaces the fixed Codex client and backend route with app-specific OAuth registration and the public Responses API. The earlier header-only candidate is superseded. Models, low reasoning, defaults and curated ordering are unchanged. This preview was subsequently parked after a workspace/plan permission rejection. The Codex device-code connection and app-identity headers are active again. See [ChatGPT integration](chatgpt-integration.md) for the preserved checkpoint, reported errors and current behavior. No push or Release packaging is included.
