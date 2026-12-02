---
layout: site
title: Privacy Policy
---

# Privacy Policy

Last updated: December 2, 2026

This Privacy Policy explains how Timestamps & Summaries for YT handles data when generating timestamps and summaries.

## Overview

Timestamps & Summaries for YT is a Safari extension and macOS companion app that generates timestamps and summaries for YouTube videos.

The app can generate summaries locally with Apple Intelligence without a cloud provider. ChatGPT and Grok sign-in, and Google Gemini API-key connections, are optional and can be used for timestamp generation or model summaries. Only Gemini requires a user-supplied API key. The app does not use a developer-operated backend.

## Information Processed By The App

When a user uses the app, the following information may be processed:

- the current YouTube video URL and video identifier
- the available transcript or captions for the current YouTube video
- the current video identifier used to request a public Shared chapter file from GitHub Pages, and the chapter text returned
- bounded video context prepared at the local summary boundary: title, channel name, cleaned description, duration, and caption source
- ChatGPT/Codex sign-in tokens and the provider account identifier used for authenticated generation
- Grok OAuth tokens after the user signs in
- a user-supplied Google Gemini API key after the user connects it
- local app settings
- a small model catalog fetched from this project's GitHub repository

## How Information Is Used

This information is used only to:

- return timestamps and summaries inside the Safari extension
- keep summary work associated with the correct video and support locally tested grounding improvements
- keep the user's ChatGPT sign-in active for generation
- keep the user's Grok sign-in active for generation
- authenticate Gemini requests against the user's Google API project
- remember local app preferences
- keep the provider model picker current

## Local Storage

The app stores its settings locally on the user's Mac.

ChatGPT/Codex and Grok access and refresh tokens are stored in the local macOS data-protection Keychain under a shared access group. Non-secret expiry metadata and settings use shared preferences. The existing security procedure moves complete legacy preference token pairs into Keychain. Tokens are not synchronized through iCloud. Signing out clears the active connection's local tokens and expiry metadata.

ChatGPT uses Codex device-code sign-in. The pairing code and temporary authorization-code/PKCE exchange are used only to complete sign-in. Generation requests include the provider account identifier when present in the access token. Grok uses a temporary browser/loopback OAuth callback; its state, verifier and authorization code are not retained with credentials.

Gemini API keys are stored in the same local data-protection Keychain access group under a distinct service and are not synchronized through iCloud. A candidate key is sent to Google's Gemini API to validate model access before saving. The input is cleared after submission; the saved key is never included in rendered app state, WebExtension messages, page scripts, diagnostic output, or request URLs. **Remove API Key** in the companion app deletes the saved key.

Shared chapters are read from this project's public GitHub Pages library. The request path contains the video identifier. GitHub receives the request and logs IP addresses for security, as described in its [Pages documentation](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages#data-collection). The request contains no transcript, provider credential or GitHub account credential. Validated chapters are cached temporarily in native memory and the page session. The extension does not read YouTube comments, publish chapter files, or send users' generated results back to the library. The separately operated bot publishes pre-generated chapter records for selected public videos.

## No Separate Developer Backend

The app does not use a separate developer-operated backend server for generation requests.

## Data Sharing

The app does not sell personal data or use data for advertising or cross-app tracking.

The app does not use a developer-operated server. The companion app and Safari extension can fetch a static model catalog from GitHub without transcripts, video URLs or provider tokens. The Shared chapter lookup requests a video-specific JSON file from GitHub Pages, so its path includes the current video identifier as described above.

For timestamp generation, timestamped transcript text is sent through the selected provider: the user's signed-in ChatGPT or Grok account, or Google Gemini authenticated with the user's API key. For provider summary generation, the current production prompt sends the timestamp-stripped transcript to the selected provider. These requests are associated with the user's provider account so that the provider can authenticate the request and return the result. The app prepares bounded title, channel, cleaned-description, duration, and caption-source context at its local summary boundary, but the production provider prompt does not currently include that metadata.

ChatGPT and Grok requests ask the provider not to store a reusable response object. Gemini uses a single-turn content-generation request without creating an app-managed conversation; Google's project settings and API terms govern its logging and data handling. This does not override the provider's security, abuse-monitoring, legal, or account-level retention practices. Provider handling is governed by the user's account, settings, and the provider's current terms and privacy documentation:

- [OpenAI data use and controls](https://openai.com/policies/how-your-data-is-used-to-improve-model-performance/)
- [xAI API security and retention](https://docs.x.ai/developers/faq/security)
- [Google Gemini API terms and data handling](https://ai.google.dev/gemini-api/terms)

When Apple Intelligence is selected, summary generation stays on the user's Mac and does not send the transcript or video context to a cloud provider for that summary. Showing Channel chapters or Shared chapters does not send transcript text to ChatGPT, Grok or Gemini.

Generation errors may display the original invalid chapter line returned by a model. This can contain video-derived text. These local error messages are not automatically sent to the developer; review any text before including it in a support report.

## Data Retention

Local settings remain on the user's Mac until the user changes or removes them. Shared chapter records for selected public videos are published in a public GitHub repository and its commit history. The extension does not upload users' generated chapters, transcripts or provider credentials to that library.

The developer does not operate a server that receives or stores transcripts, video URLs, generated results, or provider credentials. ChatGPT, Grok, and Google may retain cloud request data under their own service terms, security requirements, and the user's account settings. The app cannot delete provider-side records directly. Users should use the provider's own data controls or privacy request process for provider-side access, deletion, or retention choices.

## Security

The app uses local preferences for saved app settings and macOS Keychain for ChatGPT and Grok access/refresh tokens and Gemini API keys. During a person-initiated Grok sign-in, the companion app temporarily receives the browser callback on loopback and closes it immediately afterward. For Grok, if Safari cannot reach that loopback callback, the person may paste the callback URL or one-time authorization code into the app to finish the same short-lived sign-in; that pasted value is not saved.

No method of storage is completely secure, but reasonable steps are taken to keep local settings protected on the user's device.

## User Choices

Users can:

- use YouTube-provided chapters without connecting a cloud provider
- select Apple Intelligence for on-device summaries on a compatible Mac
- remove the app and its locally stored settings
- sign out in the companion app to clear ChatGPT or Grok sign-in tokens, or choose Remove API Key to clear the Gemini key
- review or change provider-side data controls in their ChatGPT, Grok, or Google account/project

## Contact

For support or privacy questions, please use the project issue tracker:

[https://github.com/Hlbkomer/YouTube-Timestamps-and-Summaries/issues](https://github.com/Hlbkomer/YouTube-Timestamps-and-Summaries/issues)
