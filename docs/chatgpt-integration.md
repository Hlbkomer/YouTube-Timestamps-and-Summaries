# ChatGPT integration

## Active connection

Version 1.24 uses the previous Codex device-code connection. The companion displays a pairing code and opens `https://auth.openai.com/codex/device` when the user chooses **Sign in with ChatGPT**. The native layer exchanges and refreshes Codex credentials at `https://auth.openai.com/oauth/token`, and generates through `https://chatgpt.com/backend-api/codex/responses`. No CLI helper or developer-operated server is installed.

Codex access and refresh tokens use the existing shared data-protection Keychain service. Expiry metadata stays in app-group preferences. Existing valid Codex credentials can be reused; otherwise the user signs in again. The app does not read, convert or delete the separate official-preview credential record. Credentials from the two integrations are never exchanged between their endpoints. Local Codex sign-out removes Codex credentials, not a separate OpenAI registration.

Requests use `User-Agent: TimestampsSummariesForYT/<bundle version>`, `originator: TimestampsSummariesForYT`, and `Accept: text/event-stream`. The provider account header remains attached when present in the Codex access token. No Codex CLI version is impersonated. Production and opt-in comparison requests share this identity helper.

ChatGPT, Gemini and Grok use one shared chapter parser. It preserves model timestamp values and accepts timestamp/title pairs within the actual video duration, without transcript-cue matching, snapping or editorial limits. Missing video duration stops the chapter request before provider generation. Invalid model timestamp rows are shown with their returned text in an error, and no partial result is saved. Chapters render as plain timestamp/title rows. All three providers also use the same system instruction and chapter prompt from `Shared/ProviderChapterPrompt.swift`, with the previous ChatGPT/Grok wording. See [the generation workflow](generation-workflow.md).

The curated models, descending cost order, low thinking, defaults and saved choices are unchanged. No account-based filtering, model-specific settings migration or automatic model fallback is added. Account and model availability are controlled by OpenAI. Restoring the connection does not establish Free-account eligibility.

## Preserved official preview

The full official Sign in with ChatGPT implementation is preserved in local branch `codex/chatgpt-plan-integration-preview`, commit `4e20be6ae375450c7aea96c5c138a57dbb80b6e7`. This is a source checkpoint, not a published release. It also contains the prepared 1.24 candidate and Shared chapter work as they stood before the rollback. Do not merge that whole checkpoint over newer work without reviewing the unrelated changes. Recover the integration as a reviewed change relative to its parent and the current branch.

The checkpoint includes dynamic app registration, PKCE/state/nonce, signed ID-token verification, separate account/workspace registrations, atomic Keychain replacement under a cross-process lock, rotating refresh/revocation, plan-permission UI, public Responses requests and automated coverage. Its original design documentation and tests remain available on that branch.

On November 29, 2026, the user's first authorization-code exchange returned `invalid_grant`. A second authorization attempt reported: “A required permission is unavailable. You can’t continue with this workspace and plan.” The exact denied permission and underlying account/workspace policy were not established. The user requested returning to Codex while retaining the preview for the future. A general statement that supported open-source tools are available to all ChatGPT users is not proof that this specific flow is authorized for every Free account.

The official preview's dynamic registrations and `chatgpt.tokens.use.direct` tokens must only be used with their documented public API flow. The active Codex credentials use their original backend. Any future reintroduction needs fresh user-authorized live testing, not just simulated HTTP tests. See [the release checklist](release-1.24-readiness.md) for the active candidate's remaining tests.

## Official preview references

- [Open-source/local-app flow](https://developers.openai.com/siwc/token-sharing-open-source)
- [Authorization and code exchange](https://developers.openai.com/siwc/token-sharing-open-source/sign-in)
- [Inference](https://developers.openai.com/siwc/token-sharing-open-source/models-and-inference)
- [Errors and recovery](https://developers.openai.com/siwc/token-sharing-open-source/errors-and-recovery)
