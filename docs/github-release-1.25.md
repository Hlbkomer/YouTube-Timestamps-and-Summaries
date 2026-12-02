# Timestamps & Summaries for YT 1.25

- Shared chapters come first by default, followed by Channel chapters and Generated chapters. Choose a different starting source in the app. The Chapters footer follows the same order and skips unavailable sources.
- Chapter generation starts as soon as the transcript is ready. The app uses video duration for timestamp validation when it is available and displays an error if the model returns invalid chapter rows.
- The app and Safari extension share a model catalog that can pick up compatible provider updates between releases. Valid saved model choices are preserved.
- Gemini API key setup checks model access without sending a generation request. Generation diagnostics show the model the provider reports when available.

Requires macOS 26.4 or later. Unzip the download, move the app to Applications, and enable its extension in Safari Settings.
