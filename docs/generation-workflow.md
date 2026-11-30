# Generation workflow

Version 1.24/build 10, November 29, 2026. This document describes the active Codex-based build. The official ChatGPT plan-usage preview is preserved separately as described in [ChatGPT integration](chatgpt-integration.md).

## 1. Open a supported video

The extension runs on YouTube watch/live pages. It identifies the current video, reads saved provider/model settings, checks available provider connections and discovers usable content. Chapters and Summary appear beside Transcript in YouTube's native panel when available, with a standalone sidebar fallback. Timeline remains hidden in the integrated tab row.

Video navigation invalidates old generation identities. A result for the previous video cannot replace the current video's content.

## 2. Choose the chapter source

With **Prefer existing chapters**, the source order is:

1. **Channel chapters**, supplied through YouTube.
2. **Shared chapters**, read from the public GitHub Pages library.
3. **Generated chapters**, made from the transcript with the selected provider/model.

**Always generate chapters** and an explicit per-video Generated choice bypass chapter reuse. Once a result is displayed, late discovery does not silently replace it. Footer actions let the user switch between available sources.

Channel and Shared chapters need no provider connection or transcript generation request. The extension does not read comments. The separate bot prepares Shared chapters and publishes JSON; the app only reads those files. A missing, invalid or unavailable library record falls back to normal generation.

## 3. Retrieve and reuse the transcript

Chapters generation, Summary and transcript copying share one transcript fetch/cache per video. The extension first tries passive YouTube transcript/caption sources. After failure it can read or open YouTube's native Transcript panel as a fallback. A visible transcript can be used even when the direct caption endpoint fails.

Generated Chapters receive the timestamped transcript. Provider Summary receives a copy with timestamp prefixes removed. Apple Intelligence can keep timing locally while planning its work, then removes timestamps from model prompts.

Existing Channel/Shared chapters suppress chapter generation, while Summary can still use the transcript independently. If transcript retrieval fails, generated output reports that failure; existing chapter sources remain usable.

## 4. Start the selected model request

Settings choose the chapter provider/model and the summary setting. The background routes cloud jobs to ChatGPT/Codex, Grok or Gemini, or local Summary to Apple Intelligence. Model defaults, low thinking and cost order are unchanged. There is no automatic switch to another provider/model after an error.

Each cloud result uses one provider generation request. ChatGPT, Grok and Gemini use the same system instruction and chapter prompt from `Shared/ProviderChapterPrompt.swift`, using the previous ChatGPT/Grok wording. There are no Gemini-specific chapter rules. The chapter prompt requests chronological timestamp/title lines grounded in the transcript, useful topic changes and concise titles in the detected caption language. It does not prescribe a chapter count or minimum spacing. No model is asked to critique or rewrite the returned chapters afterward.

Chapter requests also carry the actual video duration for local validation. YouTube video-details duration is preferred; the loaded main media element is a fallback when no ad is playing. This duration is not inferred from the final transcript cue or added as new provider prompt context.

A missing, non-finite or nonpositive duration stops the chapter job before a provider generation request and asks the user to retry once the video has loaded. This also applies to a live stream when no finite duration is available. Summary does not require this chapter-duration check.

The shared system instruction is:

```text
You create accurate YouTube chapter timestamps from transcripts.
```

The shared prompt template is below. Language and transcript are filled per video; the language sentence is omitted when unknown.

```text
Create chronological YouTube chapter timestamps from this transcript.
The detected caption language is {language}. Write the timestamp titles in {language}.

Rules:
- Use only the bracketed transcript timestamps as the source of truth.
- Never invent, estimate, shift, or extrapolate times.
- Output only timestamp-title lines.
- Use MM:SS Title, or H:MM:SS Title after one hour.
- Create useful chapter-level topic changes across the whole video.
- Use concise natural chapter titles, not transcript quotes.
- Prefer the earliest transcript timestamp where a topic begins.

Transcript:
{timestamped transcript}
```

## 5. Parse the completed chapter output

ChatGPT, Grok and Gemini all call `Shared/ProviderTimestampText.swift` using the same video-duration rule:

- Recognize timestamp/title pairs. If a provider adds incidental list or Markdown syntax, normalize it to plain chapter rows; chapters never render as a bulleted list. A timestamp with its title on the next line is also parsed.
- Require a valid nonnegative clock and a nonempty title.
- Keep times satisfying `0 <= timestamp <= video duration`.
- Normalize clock spelling for display while preserving its value in seconds.
- Ignore surrounding prose. An invalid clock, missing title or out-of-video timestamp fails the result and displays the original offending line. No successful partial chapter list is saved. A response with no timestamp/title pairs is also shown in an error rather than silently discarded.

The parser does not inspect transcript cues, snap times, choose topics, impose chapter-count/spacing/title-length limits, sort rows or remove duplicates. Model order and duplicate timestamps are retained. This replaces the earlier exact-cue and 20-second-alignment validators.

For a five-minute video:

| Model output | Result |
| --- | --- |
| `00:00 Introduction` | Keep |
| `02:31 Main topic` | Keep at 02:31, even without a matching transcript cue |
| `- **[2:31]** Main topic` | Display as `02:31 Main topic` |
| `05:00 Closing` | Keep at the video boundary |
| `05:01 Extra topic` | Show the returned line in an error: beyond the video. Save no chapters. |
| `02:99 Main topic` | Show the returned line in an error: invalid seconds. Save no chapters. |

Channel chapters and Shared library JSON have their own import/schema readers. They are not model-response parsing paths and are unchanged by this simplification.

The chapter prompt requests plain `MM:SS Title` / `H:MM:SS Title` output. The tolerance for incidental provider formatting does not change that requested format or the UI. The parser does not fix invalid time values or hide their presence. The user can inspect the returned line to diagnose the model/prompt failure. No in-app chapter editor is introduced.

## 6. Display, copy and cache

Accepted chapters appear as clickable sidebar rows with playback highlighting and a small source/model/time note. Titles render as text. Copy and seeking use the parsed model times.

Generated results are cached in memory and tab session storage by video, result kind, provider, model and summary setting. Completed cached results and pending jobs are reused to avoid duplicate generation. An eight-video retention policy evicts old video data together. Existing cached results are not automatically regenerated when parser code changes; testing new behavior requires a fresh generation, for example a new tab/video with no matching result cached.

The public Shared library has separate read caches and its own publishing workflow. Nothing generated by a user is automatically uploaded to it.

## 7. Summary and errors

Summary is a separate job. It uses the chosen cloud summary model or Apple Intelligence on a compatible Mac, reuses the transcript and displays its own result/model/time note. The chapter parser never processes Summary text. Apple Intelligence may plan several local calls for a transcript that does not fit its measured input budget.

Provider errors, known incomplete/truncated responses, unavailable connections, missing transcript and missing chapter duration produce errors rather than a fabricated result. No automatic billed generation retry is added. Chapters and Summary can succeed or fail independently. Native/provider credentials stay in Keychain and are not exposed to YouTube or the Shared library.

For request details and current limits, see [Gemini](gemini-integration.md), [ChatGPT/Codex](chatgpt-integration.md), [Grok](grok-integration.md) and the [architecture](../ARCHITECTURE.md).
