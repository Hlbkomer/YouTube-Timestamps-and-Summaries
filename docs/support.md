---
layout: site
title: Support
---

# Support

For help with Timestamps & Summaries for YT, email [hlbkomer@gmail.com](mailto:hlbkomer@gmail.com) or [open a GitHub issue](https://github.com/Hlbkomer/YouTube-Timestamps-and-Summaries/issues).

Current release: [version {{ site.release_version }}](https://github.com/Hlbkomer/YouTube-Timestamps-and-Summaries/releases/tag/v{{ site.release_version }}).

## Setup

- Use Safari on macOS 26.4 or later.
- Move the app to Applications, open it, and enable the extension in Safari Settings.
- Open a YouTube watch or live page. Generated chapters and summaries need captions or an available transcript.
- Channel chapters and Shared chapters work without a cloud-provider connection. Shared chapters are available for videos covered by the public library.
- In the app’s **Chapters** setting, choose which source comes first. The Chapters footer cycles through the available sources in the same order.
- Apple Intelligence can provide local summaries on a compatible Mac.
- For cloud generation, connect ChatGPT or Grok, or add your own Google AI Studio API key for Gemini. Gemini API usage is billed to your Google project.
- Choose Chapters and Summary models independently in the companion app.
- ChatGPT uses Codex device-code sign-in. If disconnected, choose Sign in with ChatGPT and enter the displayed code on the provider page. Account and model availability depend on OpenAI.

| Chapters setting | Source order |
| --- | --- |
| Shared chapters first (default) | Shared → Channel → Generated |
| Channel chapters first | Channel → Shared → Generated |
| Generated chapters first | Generated → Shared → Channel |

## Reporting a problem

Include the app, macOS and Safari versions, selected provider/models, the error message, and a video URL if it is safe to share. Tell us whether the provider shows as connected and whether Apple Intelligence is available.

Do not include API keys, sign-in tokens or private account information in support requests.

## Known limitations

- Generated output can be incomplete or inaccurate. Shared chapter coverage is limited to published records.
- Chapter generation can start once the transcript is ready. When the video duration is available, the app checks that timestamps fall within it. Invalid timestamp errors show the returned line.
- YouTube controls caption, transcript and chapter availability; livestream captions can take time to become available.
- Changes to YouTube, macOS, Safari or the selected provider can affect the extension.
- If Shared chapters are unavailable, the app tries the next source in Settings order. A newly published Shared chapter file may take up to five minutes to appear after reloading the video.

See the [privacy policy](https://hlbkomer.github.io/YouTube-Timestamps-and-Summaries/privacy.html) for data handling and provider controls.
