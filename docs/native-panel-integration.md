# Native YouTube Panel Integration

Updated: 2026-11-29

This note documents the implemented move from the extension-owned YouTube sidebar toward YouTube's native `In this video` engagement panel. The original investigation remains in [chapter-integration-investigation.md](chapter-integration-investigation.md); this file describes the current implementation.

## Goals

- Prefer YouTube's native `In this video` panel when it exists.
- Show Shared or Channel chapters in the compact extension Chapters view, using the order in Settings. Channel chapters include YouTube's creator chapters, automatic chapters, and `Key moments`. See [shared chapters](shared-chapters.md).
- Generate our own transcript-based chapters when YouTube does not provide chapters, when the global setting says to always generate, or when the Chapters footer overrides the current video.
- Keep `Summary` in the same native panel.
- Reuse YouTube's native `Transcript` tab and hide the native `Timeline` chip in the integrated row.
- Keep the standalone sidebar as a fallback when the native panel is unavailable and a transcript or validated existing chapters are available.
- Avoid patching YouTube player scrubber-bar internals.

## Code Map

Primary files:

- `YouTube Timestamps and Summaries Extension/Resources/background.js`
- `YouTube Timestamps and Summaries Extension/Resources/chapter-state.js`
- `YouTube Timestamps and Summaries Extension/Resources/content-state.js`
- `YouTube Timestamps and Summaries Extension/Resources/transcript-orchestrator.js`
- `YouTube Timestamps and Summaries Extension/Resources/generation-orchestrator.js`
- `YouTube Timestamps and Summaries Extension/Resources/content.js`
- `YouTube Timestamps and Summaries Extension/Resources/manifest.json`
- `YouTube Timestamps and Summaries Extension/Resources/page-controls.js`
- `YouTube Timestamps and Summaries Extension/Resources/native-panel.js`
- `YouTube Timestamps and Summaries Extension/Resources/popup.html`
- `YouTube Timestamps and Summaries Extension/Resources/popup.js`
- `YouTube Timestamps and Summaries Extension/Resources/youtube-helpers.js`
- `tests/js/manifest-routing.test.cjs`
- `tests/js/chapter-state.test.cjs`
- `tests/js/content-state.test.cjs`
- `tests/js/transcript-orchestrator.test.cjs`
- `tests/js/generation-orchestrator.test.cjs`
- `tests/js/native-panel.test.cjs`
- `tests/js/page-controls.test.cjs`
- `tests/js/youtube-helpers.test.cjs`
- `YouTube Timestamps and SummariesTests/YouTube_Timestamps_and_SummariesTests.swift`

Key `content.js` state:

- `state.timestampsSource`: distinguishes `generated`, `youtubeChapters` and `sharedChapters` chapter text.
- `state.selectedSidebarTab`: active user choice. An empty choice uses the video and provider defaults. Both layouts derive the selected view from this field.
- `state.nativePanelDismissed`: latches an explicit native close across observer/reconciliation passes; only an explicit reopen path clears it.
- `state.chapterPreference`: companion-app source order, loaded independently of provider status.
- `sidebarSelectionByVideoKey`: stores each video's explicit chapter source and selected sidebar tab in the current Safari tab session.
- `transcriptCache`: completed transcript results by video ID.
- `transcriptRequestCache`: one in-flight transcript request by video ID.
- `videoRetention`: one eight-video LRU owner that evicts every cache/session entry associated with an old video.

Key `content.js` flows:

- `applyPreferredChapters()` uses the selected order to import Shared or Channel rows before provider timestamp generation.
- `switchVideoChapterSource()` sets the current-video override directly on the page, clears the current chapter result, keeps the Chapters surface selected, and starts the existing timestamp generation path when generated chapters are requested.
- `chapterSourceSwitch()` exposes the alternate source action only when it is valid; generated results offer YouTube chapters only after native rows were actually discovered.
- `getPanelMount()` chooses native-panel placement first and transcript-confirmed standalone sidebar placement second.
- `getTranscript()` owns transcript caching and in-flight request de-duplication. Repeated compatible passive prefetch calls return the current promise directly, and the transcript orchestrator emits the shared-fetch diagnostic only once per request/result kind.
- `syncActiveChapterTracker()` and `syncActiveChapterHighlight()` own source-independent active-chapter highlighting.
- `startNativePanelObserver()` watches engagement-panel DOM changes and schedules one animation-frame reconciliation when YouTube rebuilds the panel.
- Summary rendering uses `renderSummaryHTML()` from `youtube-helpers.js` so safe formatting behavior is unit-tested.

Key `chapter-state.js` flow:

- `normalizeDetectionStatus()` is the page's single chapter-detection normalization rule.
- `mergeDetectionStatus()` makes a resolved per-video result monotonic: `available` or `unavailable` cannot regress to `pending` or `unknown`.
- `NATIVE_CHAPTER_DISCOVERY_GRACE_MS` keeps the structured-data and lazy-DOM discovery paths on one 30-second deadline.
- Popup presentation, background page-action caches, retry backoff, effective-source merging, and the unused native preference-save bridge action were removed when the per-video switch moved into the page that already owns the authoritative state.

Key `content-state.js` flow:

- `reduceStatusState()` preserves the last valid capabilities when a status transport request fails and derives each successful capability snapshot once.
- `createSerialRefreshCoordinator()` coalesces overlapping refresh triggers and applies a queued follow-up only after the current request completes, preventing an older response from overwriting newer state.
- `createVideoRetention()` owns recency and whole-video eviction. The current video and active transcript/generation keys are protected, while old transcript, caption, chapter, result, override, and `sessionStorage` entries are pruned together at an eight-video limit.

Key orchestration-module flows:

- `transcript-orchestrator.js` owns cache hits, in-flight request sharing, one shared-wait notification per request/result kind, request cleanup, and a retry with native-panel access when a passive prefetch fails.
- `generation-orchestrator.js` owns request-kind/timeout/transcript preparation, per-video request deduplication, background-job polling, progress callbacks, timeout normalization, and stale-result rejection.
- YouTube DOM transcript discovery and visible generation state remain in `content.js`; the extracted modules have no DOM dependency and are tested directly.

Key `native-panel.js` flow:

- `createNativePanelController()` receives explicit hooks for state, rendering, transcript copy, and generation retries.
- `getMount()` finds the native `In this video` panel and returns its shell, content body, and tab list.
- `syncTabs()` injects, orders, selects, and resyncs extension-owned native chips.
- `syncNativeOwnedTabVisibility()` always hides the native `Timeline` chip in the integrated row, and hides YouTube's native `Chapters` or `Key moments` chip while imported or replacement chapters use the compact extension view. The existing reversible visibility marker restores the original inline display during cleanup.
- `syncNativeOwnedTabSelectionAppearance()` temporarily suppresses native Transcript/Timeline pressed styling while an extension tab owns the shared content surface, without changing YouTube's internal chip classes.
- `syncContentVisibility()` hides YouTube-owned body content while an extension tab is active and restores it for native tabs.
- `syncHeaderCopyButton()` owns the header copy button beside YouTube's close button.
- `syncBodyViewport()` owns native panel body height and scrolling.

Key `page-controls.js` flow:

- `createPageControlHandler()` routes only extension-owned controls identified by extension data attributes.
- The same handler is attached at the stable window and document capture boundaries, with the standalone Shadow Root as a fallback.
- Replaced YouTube chip rows and headers therefore do not create a period where extension tabs or Copy lack a listener.
- YouTube-owned Transcript, Timeline, chapter/Key moments, and Close controls do not match the click router. Transcript and Close remain visible native interactions; Timeline is hidden by product choice; the native chapter chip is presentation-only and is hidden when its data has been migrated.
- `isExtensionOwnedNativeControlNode()` identifies observer records created inside injected tabs and header actions so reconciliation ignores its own DOM work.

Key `youtube-helpers.js` flow:

- `parseNativeYouTubeChapters()` reads native chapters from YouTube structured data.
- It prefers engagement-panel macro markers, searches nested macro-marker data used by `Key moments`, and falls back to player-bar chapter renderers.
- It deduplicates repeated chapter entries before returning normalized `{ time, label, seconds }` items.
- `renderSummaryHTML()` safely renders summary paragraphs, bold text, bold section labels, top-level bullets, and one nested bullet level while escaping raw HTML.

## User-Facing Behavior

The extension opens and augments YouTube's native `In this video` panel for its own results. It does not prevent or replace native Close or Transcript clicks. Timeline is hidden in the integrated tab row without removing its DOM or intercepting its native events. Because the extension can make the existing shell visible while YouTube's private state still considers it closed, it observes Close and finalizes hiding that same shell after YouTube receives the click. The separate `Show transcript` command in the video description is routed through the existing in-panel Transcript chip when the integrated shell is available, because YouTube otherwise opens a second transcript-only engagement panel without Chapters or Summary.

The intended tab order is:

1. `Chapters`
2. `Summary`
3. `Transcript`

### Close and reopen ownership contract

The panel has two state owners that can temporarily disagree: the extension controls the DOM visibility needed to mount Chapters/Summary, while YouTube keeps a private open/closed state for its native engagement surfaces. Showing the existing DOM node does not necessarily tell YouTube that it is open. This was the root cause of Close working only after visiting Transcript and failing again after a `Show transcript` reopen.

Keep these invariants together:

- Observe Close at the stable window capture boundary, not only on a header element that YouTube can replace.
- Do not cancel, replace, or stop the native Close click. YouTube must receive it first.
- Finalize closure on the next event-loop turn by hiding the integrated parent shell the extension made visible and marking the local lifecycle `closed`.
- Apply that finalization when Close originates from the parent Chapters/Summary shell or from a Transcript/Timeline sibling surface; otherwise closing Transcript can reveal a second panel underneath.
- Keep `state.nativePanelDismissed` latched through mutation-observer reconciliation. A still-visible frame during Close is not a reopen.
- Route the description-level `Show transcript` command through the integrated Transcript chip when available. Record the choice and reset the close latch immediately. Update the panel after YouTube processes the click.
- Do not add polling, repeated synthetic clicks, or YouTube-private chip-class mutations to this lifecycle. The symmetric open/close boundary plus the existing observer is sufficient.

The automated regression tests cover direct Close from Chapters, Close from a reopened Transcript sibling, and three repeated Close -> `Show transcript` -> Close cycles. The manual release matrix repeats the same sequence in Safari because YouTube's private state cannot be reproduced completely by DOM mocks.

`Timeline` is hidden in the integrated tab row, including when YouTube replaces or localizes the chip. `Transcript` remains visible and YouTube-owned. `Summary` and the unified compact `Chapters` view are extension-owned tabs injected into the native tab row.

The [October 18 history audit](timeline-history-audit-2026-10-18.md) records the earlier decision to preserve an available Timeline tab. The subsequent explicit user request to hide Timeline supersedes that presentation policy. Native Timeline recognition, handoff, and sibling-close handling remain for compatibility with YouTube state; the historical Timeline interaction tests below cover those internal paths, rather than a visible Timeline button.

When Channel chapters are selected:

- the YouTube timestamps and labels are rendered as compact rows in our `Chapters` tab
- the native YouTube `Chapters` or `Key moments` chip is hidden to avoid a duplicate, roomier list
- a small caption identifies YouTube as the source
- `Summary` remains available

When generation is selected, transcript-based chapters appear in the same panel and the active chapter is highlighted during playback. If the native panel cannot be mounted, validated existing chapters or a usable transcript can support the standalone sidebar.

## Unified Chapter Source And Presentation

Chapter source selection and chapter presentation are intentionally separate:

- `View channel chapters` means “switch to timestamps and labels supplied by YouTube.” It does not mean “show YouTube's native card list.”
- `Generate chapters from transcript` means the matching generated result does not exist yet and must be created with the selected provider.
- `View generated chapters` means a matching generated result is already cached and switching does not start another provider request.
- All sources use the same compact `Chapters` view, timestamp links, copy control, scrolling, and active-row highlight.
- The panel identifies imported rows with `Channel chapters.` or `Shared chapters.` and generated rows with `Chapters generated with <model> in <time>.`
- Copied chapters from every source end with `Timestamps created with Timestamps & Summaries for YT, a free Safari extension.`
- The footer advances to the next available source in the Settings order, looping back after the last source.

YouTube's chapter-like surface is treated first as a discovery signal and then as a data source. The extension does not hide that surface merely because a `Chapters` or `Key moments` label exists. It waits until one of these outcomes is stable:

1. Timestamp/label rows are extracted. Detection becomes `available`, the rows are cached for the video, the compact Chapters view is selected, and the duplicate native chapter chip is hidden.
2. The current data proves there are no chapters and no lazy chapter surface is visible. Detection becomes `unavailable` and generated chapters may start.
3. A lazy Chapters/Key moments surface exists but has not exposed rows. Detection stays `pending` until rows arrive or the shared 30-second deadline expires; after the deadline, generation is the safe fallback.

Do not reintroduce source-specific chapter renderers. Uniform presentation is now an invariant; only the origin caption and the source-selection state should differ.

## Native Panel Mounting

The content script identifies YouTube's parent `In this video` engagement panel by its visible title or its native chip row. The creator/automatic macro-marker panels are separate sibling panels and are used only as live chapter-data sources, not mistaken for the parent mount.

Important implementation points in `content.js`:

- `nativePanel.getMount()` finds the native parent panel, direct `#content` child, and native tab list. Keep the mounted shell while it is visible and still qualifies. If it is gone or hidden, choose another usable shell.
- Parent recognition is positive rather than shape-only: accept the exact `In this video` title, or a target-less tab row with recognized Transcript/Chapters/Timeline semantics. Never accept an arbitrary target-less panel merely because it contains two buttons; YouTube's structured Description panel can briefly expose similar markup.
- `nativePanel.open()` makes the existing native panel visible, resumes a pending Transcript selection, and respects a person's explicit close.
- Close uses a three-phase local lifecycle (`idle`, `closing`, `closed`) alongside `state.nativePanelDismissed`. A stable window capture listener observes the native Close click without cancelling it. On the next event-loop turn, after YouTube's handler has run, it hides the extension-opened parent shell and marks the lifecycle closed. The same route recognizes Close on Transcript/Timeline sibling surfaces, so closing a reopened native surface cannot reveal the integrated shell underneath. A later explicit reopen resets the latch.
- `nativePanel.syncTabs()` keeps extension-owned chips ordered and synced with YouTube-owned chips.
- `getPanelMount()` prefers the native panel and falls back to the old sidebar target only when native mounting is unavailable.
- Native placement is independent from chapter-source detection. As soon as the `In this video` shell exists, Chapters/Summary mount there even if native chapter detection is still pending.
- A separate five-second placement window covers ordinary shell replacement and short pre-roll transitions. If the native shell still does not exist, a confirmed transcript releases the standalone sidebar; pending or unavailable transcripts keep it unmounted. Chapter-source detection may continue independently for up to 30 seconds.

Once the host has been placed natively for the current video, transient native-panel lookup failures do not immediately move it back to the standalone sidebar. This avoids flicker when YouTube briefly rebuilds the panel during `Timeline` or `Transcript` tab switches.

### Watch-page controller lifetime

Each watch/live document has one sidebar controller. Before installing listeners or scheduling work, `content.js` dispatches a cancelable DOM event. An active controller cancels the event, including when Safari injects into a different script world. A full reload or a separately opened Safari tab gets its own document and controller.

A single rendered host ID can coexist with multiple script instances. The startup check protects controller ownership. The per-node listener guards protect event wiring when YouTube replaces a control. See the [Safari input investigation and code history](history/safari-sidebar-input-2026-12-23.md).

### Watch-to-watch SPA navigation

Clicking another YouTube video usually changes the current document through YouTube's single-page navigation instead of reloading Safari. The original page's inline `ytInitialData` remains stale, so the integration must not treat it as data for the new video.

The navigation lifecycle is:

1. `yt-navigate-start` opens a bounded transition window but never removes tabs, resets results, or caches response/chapter data. YouTube fires it while the outgoing page is still visible and may still attach the previous video's response; an empty destination URL is therefore treated as ambiguous. Shorts retain their explicit full-navigation handling without first dismantling the visible watch UI.
2. While that transition window is active, the URL fallback and native-panel observer do not reconcile the outgoing shell. This prevents two competing early resets while YouTube is still replacing the destination DOM.
3. `yt-navigate-finish` closes the transition window, records the current URL, caches its destination-validated page response, restarts the scoped observer if necessary, and schedules bounded follow-up reconciliations. A watch-to-watch change mounts the destination sidebar during reconciliation. Committed non-video destinations clean up at this point.
4. `yt-page-data-updated` refreshes the per-video SPA response cache when YouTube publishes the new data separately from the finish event.
5. A 500 ms URL-only check calls the same reconciliation path if Safari misses a YouTube event. It performs no DOM scan or render while the URL is unchanged and waits up to three seconds for an in-progress navigation's normal finish event before taking over.
6. `reconcilePanel()` detects the new video key, resets visible result/loading/tab state, preserves caches keyed to other videos, starts a new chapter-discovery window, removes the old host, and mounts a fresh host into the new native panel or fallback location.

Every chapter-bearing SPA data source must prove ownership before it can populate the destination video:

- navigation data with a declared player video ID is rejected when that ID differs from the active URL's video key
- the live player response is parsed only when `videoDetails.videoId` matches the active video key
- macro-marker DOM rows with their own endpoint are accepted only when that endpoint matches the active video
- macro-marker rows without an endpoint are accepted only after the current player response matches the active video

These checks prevent the previous video's still-mounted panel/player data from being cached under the destination video during YouTube's transition.

Async generation work follows the same ownership rule. Generation IDs are monotonically invalidated rather than reset to zero when the video changes, and a continuation is current only when both its video key and generation ID match. Stale work returns without clearing loading state. This prevents an old video's request from colliding with the destination video's first numeric ID and making `Chapters...` lose its ellipsis the next time a tab click repaints the row.

The follow-up reconciliation delays are bounded to 100 ms, 300 ms, 700 ms, 1.5 seconds, 3 seconds, and 5 seconds, and each timeout is discarded if the URL changes again. This covers YouTube builds where the finish event precedes the new engagement-panel DOM without creating a permanent heartbeat.

Tab-row synchronization uses a fast path:

- watch-to-watch reset removes the old result host but preserves injected Chapters/Summary controls and the header action until YouTube replaces that native chrome
- engagement-panel mutations queue one animation frame for tab synchronization, host placement, content rendering, and sizing
- the observer callback only schedules reconciliation. Synchronous DOM writes can trigger more mutation callbacks before Safari processes input or paints
- `maybeAutogenerateAnalysis()` is started through `autogenerateAnalysisInBackground()` and is never awaited inside `reconcilePanel()`
- automatic attempts are tracked independently for Chapters and Summary; resolving or attempting one kind cannot mark the other kind complete
- generation failures are logged by that background wrapper without holding or rejecting the DOM reconciliation lock

This ordering is intentional. Do not await transcript acquisition, background jobs, or provider generation from `reconcilePanel()`; doing so lets native Transcript/Timeline render first while Chapters/Summary wait behind unrelated work.

The URL check is not a panel heartbeat. Do not change it to call `ensurePanel()` unconditionally; repeated panel reconciliation previously contributed to unstable controls and unnecessary YouTube DOM churn.

The extension uses a scoped `MutationObserver` for engagement-panel changes instead of a periodic heartbeat. This lets it restore its own chips after YouTube rebuilds the panel without reopening a panel the user explicitly closed or reacting to unrelated page updates.

The observer must not react to extension-owned mutations. Earlier synchronization unconditionally rewrote injected tab text and the copy-button SVG; the observer saw those changes, scheduled another reconciliation, and created a frame-by-frame feedback loop that made clicks unreliable. The current invariants are:

- records within extension controls or containing only added or removed extension controls are ignored
- native chip recognition uses DOM text and accessibility labels without a layout-dependent text read
- tab text and ARIA values are written only when the value changed
- the copy SVG is replaced only when its `copy`/`copied` visual state changes
- native tab visibility is changed only when the desired hidden state changes

Keep these operations idempotent. Do not replace an injected control merely to refresh its appearance.

## Native Chapters

Native YouTube chapters are parsed before timestamp generation.

Current chapter sources:

- `ytInitialData` engagement-panel `macroMarkersListRenderer`
- nested `macroMarkersListItemRenderer` data used by automatic `Key moments` surfaces
- player overlay `chapterRenderer`
- hidden macro-marker DOM nodes
- the live YouTube `Chapters`/`Key moments` tab and segmented player bar as signals that list data may still be loading

Chapter availability has an explicit `pending`, `available`, or `unavailable` state. `Available` means timestamp/label rows were actually extracted and can be migrated, not merely that YouTube displayed a chapter-like tab or segmented scrubber. A current `ytInitialData` response is authoritative unless a visible lazy Chapters/Key moments surface indicates that its macro-marker list may still arrive; in that case the extension waits until the discovery deadline. Once resolved, the source stays stable for that video instead of changing after generation has begun.

### In-panel chapter source state

The content script owns source discovery, the displayed result, and the per-video override. No popup/background copy of that state exists.

Source precedence is:

1. An available explicit footer choice for the current video from the sidebar session.
2. The companion-app preference, which orders Shared and Channel sources ahead of generation or chooses generation directly.
3. Each fallback becomes eligible when the sources ahead of it are unavailable.

The displayed result's `state.timestampsSource` controls the attribution. A footer action chooses a source for the current video in the current Safari tab. Shared and Channel choices wait for discovery after a reload and use the Settings order if the chosen source is unavailable.

The footer offers a single action for the next available source, beginning after the displayed source in the Settings order. It waits for discovery before skipping a source and displays only attribution when no alternate is available. Summary captions display attribution only.

All chapter footer variants use a compact left-aligned caption after the final chapter, separated by the same standard result spacing used for summary captions. When present, the source action is a block-level second line with no terminal punctuation. Only the action is underlined, and it inherits the caption's normal font weight.

The action is a semantic button styled as a small link. It is routed through the same stable `page-controls.js` capture boundary as Chapters, Summary, Copy, and timestamp links, so a YouTube rerender cannot leave it visibly present but detached from its handler. Switching to generated chapters reuses a cached generated result when available; otherwise it starts the existing transcript/provider generation flow. Switching to YouTube chapters uses cached extracted rows and never displays YouTube's roomier native list.

When Channel chapters win, `applyPreferredChapters()` sets the result source to `youtubeChapters`. When Shared chapters win, it uses `sharedChapters`. Both sources satisfy the Chapters tab and supply its attribution.

Summary can start independently of the chapter source and shares the video's transcript fetch with other consumers. When automatic summaries are enabled, a provider-status refresh can start a summary once the configured engine becomes available. In on-demand mode, the Summary tab starts generation when selected.

The chapter source preference lives in shared app-group settings as `generation.chapterPreference`.

Supported values:

- `preferShared`: use Shared chapters, then Channel chapters, then Generated chapters. This is the default for fresh and former **Prefer existing chapters** settings.
- `preferChannel`: use Channel chapters, then Shared chapters, then Generated chapters.
- `alwaysGenerate`: use Generated chapters, then Shared chapters, then Channel chapters. The picker calls this **Generated chapters first**. Invalid generated chapter rows surface the validation error.

Generated Chapters use the shared prompt and parser for ChatGPT, Grok and Gemini. Model timestamp values are preserved and checked against the actual video duration when available. Invalid clocks, missing titles or out-of-video rows show the offending returned line in an error, and no partial result is saved. See [the generation workflow](generation-workflow.md).

## Chapter Source Preference And Override

The companion app exposes the global chapter source preference. It remains the default for each video. The Safari toolbar popup now contains only the Settings action; it does not inspect the active tab or hold chapter-source state.

The Chapters footer cycles through the available sources for the current video in Settings order. The action advances from the displayed source and wraps around to the first eligible source.

- `Generate chapters from transcript` / `View generated chapters`: select generated extension chapters for the current video session. The label reflects whether a matching cached result already exists and is omitted when timestamp generation is unavailable.
- `View channel chapters`: select extracted YouTube chapters for the current video session. This action is omitted until usable native rows exist.
- `View shared chapters`: select the video's validated Shared library record.

Important implementation points:

- the companion app persists the shared `GenerationSettings.chapterPreference`. The lightweight `ai:getChapterPreference` reply is the source of the default order. A slower provider reply cannot replace it
- the content script keeps explicit source and tab choices independently in Safari tab session storage. Reviving a video in that tab can restore both choices
- `switchVideoChapterSource()` applies the override directly; no runtime-message relay is involved
- `applyPreferredChapters()` resolves the explicit footer choice first. Only the automatic selection follows changes to the default order in Settings
- `chapter-state.js` owns the 30-second native-discovery grace and monotonic status merge
- the integrated panel has one Chapters tab for all three sources. If YouTube recreates its native Chapters chip and a click reaches it, the click selects the compact view with the current source
- existing timestamp generation, transcript fetching, caching and active-row highlighting are reused
- the generated footer does not render a YouTube-source action when the active video has no extracted native chapter rows

This replacement is panel-only. It does not rewrite YouTube's player scrubber chapter segments.

## Extension Tabs

The extension injects tab wrappers into YouTube's native tab list.

Important implementation points:

- `extensionTabKinds()` returns extension-owned tab kinds.
- A single sidebar selection records the last user choice for the current video. The Safari tab's session storage restores that choice when the video is revisited or reloaded. Chapter source is saved separately.
- A saved Transcript selection opens the native Transcript control once, when the control is available and the page is visible. Transcript fetches can use an already open panel without changing the saved selection.
- `visibilitychange` schedules a single reconciliation on return. A stable mount receives native controls and visibility updates without replacing the rendered results. If YouTube replaces the panel, reconciliation moves the existing host beside the new content container. Window focus checks settings and provider status.
- `nativeTabWrapper()` creates extension-owned native-looking chips.
- `reorderTabs()` keeps a stable order across YouTube tab layouts.
- `attachNativeOwnedTabListener()` records a trusted native click immediately and lets YouTube handle it. The deferred repaint reads the latest selection, including any newer click.
- The extension host mounts beside YouTube's content container inside the panel shell. YouTube can disable pointer input inside its own content without affecting extension rows. When an extension tab is active, `syncContentVisibility()` hides YouTube's content and its separate Transcript, Timeline, and Chapters surfaces. The host's hidden state has an explicit display rule for Transcript.
- `handlePagePanelCloseClick()` recognizes the parent and Transcript/Timeline sibling Close controls at the stable window boundary. It preserves YouTube's event, then `dismissIntegratedPanel()` finalizes hiding the extension-opened parent shell on the next event-loop turn and keeps reconciliation latched closed.
- `handlePageTranscriptOpenClick()` recognizes the trusted video-description transcript action at the stable window capture boundary. When an integrated Transcript chip exists, it cancels that separate page command, reopens the existing shell if needed, and clicks the native chip. If no integrated mount/chip exists, YouTube receives the original command.
- Extension-owned clicks are routed by `page-controls.js` at the stable page boundary instead of depending on listeners attached only to replaceable YouTube nodes.
- When Chapters or Summary becomes active, `syncNativeOwnedTabSelectionAppearance()` clears stale native `aria-selected`/`aria-pressed` values and applies a visually inactive marker to the wrapper. Marker CSS reaches the nested `.ytChipShapeChip` and its paint pseudo-elements, so a delayed YouTube rerender cannot make Transcript or Timeline look selected alongside the active extension tab.
- YouTube retains control of its chip classes. When a native tab is selected, the extension removes its inactive marker and updates ARIA from the current sidebar selection.

The injected tabs are not real YouTube renderer objects. They are DOM elements that match the native chip behavior closely enough for the current desktop watch page.

### Tab color and paint-layer contract

The tab row must use one visual palette across extension-owned Chapters/Summary and YouTube-owned Transcript/Timeline controls. Loading is a state change, not a color state.

Native-panel rules:

- An inactive extension tab uses YouTube's `--yt-spec-badge-chip-background` and `--yt-spec-text-primary` tokens. Hover uses `--yt-spec-button-chip-background-hover`.
- A selected extension tab uses YouTube's primary/inverse text colors; the dark-theme selected fallback uses YouTube's static white token with dark text.
- `aria-busy="true"` remains on a generating tab for accessibility, and its label gains an ellipsis, but there is deliberately no busy-specific opacity, background, or text-color rule. A busy inactive tab must look exactly like an idle inactive tab; a busy selected tab must remain selected.
- While Chapters or Summary owns the panel, the reversible native-tab marker clears retained backgrounds and shadows from the YouTube wrapper, button, tab-role node, and their paint pseudo-elements. Exactly one inactive fill is then applied to the exact `.ytChipShapeChip` element.
- Do not use a broad `[class*='ytChipShapeChip']` paint selector. YouTube can use that stem on more than one nested element, causing the same translucent color to be composited multiple times.

Standalone fallback rules:

- `.wrap` owns `--tab-background`, `--tab-background-hover`, `--tab-selected-background`, and `--tab-selected-text`.
- The light and dark theme branches set those variables; the shared `.tab`, `.tab:hover`, and `.tab.active` rules only consume them. This keeps later base rules from accidentally overriding dark-mode colors through cascade order.
- The standalone fallback also has no busy-specific color selector. Its label and `aria-busy` state follow the same contract as the native panel.

Pixel comparisons during the fix exposed two distinct layering failures in the current light YouTube theme: an ordinary inactive chip measured `#F5F5F5`, a retained native selected layer plus the inactive layer measured `#EBEBEB`, and applying `opacity: 0.72` to the inactive chip produced `#F8F8F8`. These values are diagnostic examples, not hardcoded palette constants; YouTube's live theme tokens remain authoritative. When comparing screenshots, sample a flat interior area away from text, rounded-edge antialiasing, hover state, and the cursor.

The JavaScript regression suite locks the structural invariants: native inactive paint occurs on one exact chip layer, retained outer layers are transparent, no broad chip-class substring selector exists, and neither native nor fallback tabs define busy-specific colors.

## Copy Controls, Clipboard Flow, And Shared Transcript Fetching

Transcript acquisition is shared across:

- timestamp generation
- summary generation
- native transcript copy

Important implementation points:

- `transcriptCache` stores completed transcript results by video ID.
- `transcriptRequestCache` stores one in-flight transcript request per video ID.
- `getTranscript()` owns cache reuse and in-flight de-duplication.
- `prefetchTranscript()` starts passive transcript fetching when generation can use it.
- `prefetchTranscriptForCopy()` starts the shared transcript fetch when the native `Transcript` tab is active.

Copy prefetch uses the transcript rows already loaded by the native view or fetches the data directly. Generation can also use the existing native Transcript control if the direct sources fail.

The native header copy button is injected beside YouTube's close control. It copies:

- generated/native chapters while `Chapters` is active
- generated summary while `Summary` is active
- the full transcript while `Transcript` is active

The transcript copy path avoids async transcript discovery during the clipboard click. The transcript is read or prefetched before enabling the copy button, which avoids Safari losing the user activation needed for clipboard writes.

Clipboard behavior is shared by the native header control and standalone sidebar control:

- the WebExtension manifest requests `clipboardWrite`
- Safari's selection-based `document.execCommand("copy")` path runs synchronously inside the user gesture
- `navigator.clipboard.writeText()` is the page-context fallback
- `ai:copyText` asks the extension background context to write when page-context methods are denied
- failed writes render an explicit error instead of failing silently
- a successful write changes the copy icon to a green checkmark with a short pulse, then restores the copy icon after 1.4 seconds

Native header actions, tab lists and the extension's shadow roots use per-controller `WeakSet` instances to wire each node once. DOM marker attributes identify rendered elements. Event listeners belong to the controller that wired them.

## Sizing And Scrolling

The native panel body has a stable scroll viewport so tab switches do not resize the whole panel around short and long extension content.

Important implementation points:

- `syncBodyViewport()` calculates a stable body height.
- The height is capped by YouTube's native panel bottom and the browser viewport.
- `.native-body` owns scrolling for `Chapters` and `Summary`.
- Moving an existing host within the same shell can reset its scroll position in WebKit. Reconciliation checks the host's parent and leaves it in place when YouTube inserts neighboring elements.
- The old `max-height`-only behavior was avoided because it let short tabs shrink and long tabs grow, causing visible panel jumps.

This keeps `Summary` scrollable without letting text get clipped below the visible native panel.

## Timeline And Native Tab Switching

YouTube's `Timeline` and `Transcript` can rebuild engagement-panel surfaces. YouTube receives its native tab and Close clicks. The extension records tab choices synchronously and updates presentation after the native click. For Close, it also hides the shell it made visible. A scoped mutation observer keeps the fallback sidebar from appearing during transient native-panel rebuilds.

The page-level `Show transcript` control opens `PAmodern_transcript_view` separately. When the integrated Transcript chip is available, the trusted page action uses that chip so the sidebar retains the integrated tab row. The visible handoff follows the native click.

After the round trip from Transcript or Timeline back to Chapters/Summary, only the extension tab may look selected. Native selected styling is suppressed for as long as extension content owns the panel body.

### Native tab selection ownership contract

The tab row combines two independent state owners:

- the extension owns `Chapters` and `Summary`
- YouTube owns `Transcript` and `Timeline`

The handoff must preserve both owners' state instead of trying to make YouTube's private chip classes the extension's state model:

1. When Transcript or Timeline is clicked, the capture listener records the choice and lets YouTube process the click. On the next event-loop turn, the visual marker and native ARIA reflect the latest selection.
2. When Chapters or Summary is clicked, the extension selects its own tab and applies `data-yts-native-owned-tab-visually-inactive` to each YouTube-owned tab wrapper. It temporarily changes stale native `aria-selected` and `aria-pressed` values to `false` while extension content is visible.
3. The marker's scoped CSS clears the wrapper/button/tab-role paint layers and their pseudo-elements, then paints the exact nested `.ytChipShapeChip` once. This is necessary because changing only the outer button or ARIA state does not remove every version of YouTube's selected background, while painting multiple translucent layers makes the chip visibly darker.
4. The extension must leave YouTube's `ytChipShapeSelected`, `ytChipShapeActive`, and `ytChipShapeInactive` classes untouched. Returning to Transcript or Timeline removes the marker and exposes YouTube's retained native selection state, so the native button paints correctly on the second and every later round trip.

The marker exists while an extension tab is active. The native button and its wrapper use the same sidebar selection to render their ARIA state.

Two previous partial fixes explain why every part of this contract matters:

- Clearing only outer ARIA/CSS state allowed Transcript to remain visibly pressed beside Chapters or Summary because the selected paint lived on a nested chip layer.
- Removing YouTube's selected/active classes made the first switch away look correct, but corrupted YouTube's internal selection state. A later click could display Transcript content without repainting its button as selected.

Do not replace native in-row handlers or add/remove/toggle YouTube chip-state classes. Extension controls are routed by `page-controls.js`; native Transcript and Timeline clicks must continue through YouTube. The only intentional synthetic native click is the description-level `Show transcript` adapter, which invokes the existing Transcript chip instead of allowing YouTube's separate transcript-only panel command to compete with the integrated shell.

## Active Chapter Highlight

Imported YouTube chapters, automatic Key moments, and generated chapters all track the current video time in the compact view.

Important implementation points:

- compact chapter rows receive `data-chapter="true"` regardless of source
- the current chapter receives `data-active="true"` and `aria-current="true"`
- CSS bolds the active chapter row
- a lightweight video event tracker listens to `timeupdate`, seeking events, metadata load, and play
- the tracker updates DOM attributes without re-rendering the panel
- a chapter click seeks within the current video and updates the shareable timestamp without rerunning sidebar navigation

The imported list is highlighted only inside the extension view; YouTube's player scrubber is not modified.

## Fallback Behavior

The standalone sidebar remains available when the native `In this video` panel cannot be found **and** the shared transcript detector has confirmed a usable transcript. Native placement does not require a completed transcript when YouTube already exposes caption-track evidence, imported chapters, or an existing result. It does require one of those positive content signals: an empty native shell alone is never opened because YouTube can repurpose that shell as Description on captionless live pages.

The fallback remains important because:

- YouTube DOM is private and can change
- transcript-backed generation should remain usable on layouts that omit the native shell
- localized or experimental YouTube layouts may not have the same native structure

If neither a genuine native shell nor a usable transcript exists, the extension leaves the page untouched: it does not mount the fallback, start automatic generation, show a transcript error, or open YouTube's structured Description engagement panel. Parent-shell recognition fails closed on every explicit `target-id`; the currently observed parent is targetless, while Description, Transcript, comments, ads, and chapter-data siblings carry their own targets. This prevents a targeted Description surface from qualifying during post-live initialization even if it temporarily retains stale `In this video` title or chip semantics. The controller also remembers when it changed a hidden parent shell to expanded and restores that hidden state if the element is subsequently retargeted or the caption/chapter/result evidence disappears. While passive transcript discovery is pending, fallback placement also remains pending so an error-only sidebar never flashes before disappearing. One availability state in `transcript-orchestrator.js` owns `unknown`, `pending`, `available`, and `unavailable`; placement and generation consume that state instead of running separate transcript detectors.

The native transcript fallback never expands a generic video description. Even inside `ytd-video-description-transcript-section-renderer`, a control must carry recognized transcript semantics such as `Show transcript` or localized `Prepis`; renderer ancestry alone is not evidence because captionless live pages can expose an empty or reused shell containing unrelated controls. This guard is paired with strict native-shell recognition so a transcript-free Description surface cannot be mistaken for, or opened in place of, `In this video`.

The unified Chapters surface renders `Checking for existing chapters...` while the selected source order is being resolved. Its tab uses the same busy ellipsis as generation. The result uses Shared or Channel chapters when available in that order, or starts transcript-backed generation once both sources are unavailable.

Do not remove the transcript-backed fallback until the native path has been tested across enough YouTube layouts.

## Known Caveats

- Generated chapters do not become native player scrubber-bar segments.
- YouTube may change private renderer names or tab structure without notice.
- Native chip labels are localized, so target IDs and renderer structure are preferred where possible.
- The extension-owned chips look and behave like native chips, but YouTube does not own their state internally.
- `Timeline` remains the most fragile native tab because it can trigger additional YouTube panel churn.

## Regression Checklist

When changing this area, test:

- video with creator-provided native chapters
- video with automatic native chapters
- video where automatic chapters are labeled `Key moments`
- native/Key moments Chapters populate without provider timestamp generation, and Summary uses the shared transcript when requested automatically or on demand
- video without native chapters
- video with `Timeline`, `Chapters`, and `Transcript`
- video with `Chapters` and `Transcript` only
- imported and generated `Chapters` active-row highlighting during playback and seeking
- companion app chapter source setting
- Safari popup contains Settings only and does not request `activeTab`
- the footer follows the selected order from each current source and skips unavailable sources
- the footer shows `Generate chapters from transcript` when generation is next and `View generated chapters` when the matching result is cached
- chapter source footer is left-aligned with no blank line or preserved indentation before it
- switching native -> generated -> native repeatedly preserves the correct rows, attribution, active highlight, and source action
- without a connected timestamp provider, the native result remains intact and does not offer a generation action
- a new video starts from the companion-app default instead of inheriting the previous video's override
- no duplicate `Chapters`/`Key moments` chip while imported or regenerated chapters use the compact view
- native `Transcript` copy button
- generated `Chapters` copy button
- generated `Summary` copy button
- green copied-checkmark confirmation and automatic reset
- copy failure produces visible feedback instead of a silent no-op
- reload a watch page and repeatedly click Chapters, Summary and Transcript. Switch to another Safari tab, return, and repeat. Each click should take effect once and the selected view should remain visible after YouTube updates the panel
- first-click response after YouTube rebuilds the native chip row or header
- repeated rapid switching does not lose Summary/Chapters/Copy clicks
- Transcript -> Chapters -> Transcript repeated at least three times; exactly one tab looks selected, the content matches it, and button/wrapper ARIA matches the visible owner on every cycle
- Transcript -> Summary -> Transcript repeated at least three times with the same visual, content, and ARIA checks
- Timeline -> Chapters -> Timeline and Timeline -> Summary -> Timeline repeated where Timeline is available, with the same checks
- returning from Transcript/Timeline leaves only Chapters or Summary visually selected
- selecting Transcript/Timeline again restores its pressed appearance as well as its native content
- no extension code adds, removes, or toggles YouTube's `ytChipShapeSelected`, `ytChipShapeActive`, or `ytChipShapeInactive` classes
- inactive Chapters, Summary, Transcript, and Timeline fills match with the cursor away in both light and dark themes
- generating `Chapters…` or `Summary…` keeps the same inactive or selected colors it had before generation began
- native inactive styling has no doubled wrapper/button/chip paint layer, including after Transcript/Timeline -> Chapters/Summary handoff
- scroll long Chapters and Summary results while the video is playing. Check that the view does not snap back and a click on a visible row still seeks
- switching repeatedly between `Chapters`, `Summary`, `Transcript`, and `Timeline`
- choose different sidebar tabs in two Safari tabs and switch between them. Check that the selected tab, chapter source, and scroll position persist in each tab
- load on Chapters, press Close once without visiting Transcript first, and confirm the panel closes without reconciliation reopening it
- use the video-description `Show transcript` action to reopen, close again from Transcript, and confirm the panel closes while Chapters/Summary remain available on the next reopen
- repeat Close -> `Show transcript` -> Close at least three times and confirm every Close works and no underlying or duplicate panel is revealed
- while Chapters is visible, use `Show transcript` and confirm the page does not scroll to or reveal a second transcript-only panel beneath the integrated shell
- YouTube SPA navigation between videos
- watch-to-watch navigation when `yt-navigate-start` has no destination URL
- watch-to-watch navigation with delayed chapter discovery shows `Checking for existing chapters...` and avoids a duplicate YouTube Chapters chip
- watch-to-live and live-to-watch navigation
- navigation recovery when the finish event is missing but the URL changes
- homepage/feed-to-video navigation forces a real reload so Safari injects the watch-page content scripts
- previous-video chapter rows never appear or become cached on the destination video
- while generated chapters are running after a video/source transition, repeatedly switch Summary -> Chapters; `Chapters...` and `aria-busy="true"` remain stable until that exact video/job finishes
- Chapters and Summary appear with, or before, native Transcript/Timeline rather than arriving after analysis startup
- fallback sidebar behavior when the native panel is unavailable
- no standalone sidebar or automatic generation when both the native panel and transcript are unavailable
- on a transcript-free video such as `RlLPXhP-Qxk`, confirm no extension surface appears and YouTube's `Description` engagement panel remains hidden unless the user explicitly opens it

Run at minimum:

```sh
node --check "YouTube Timestamps and Summaries Extension/Resources/content.js"
node --check "YouTube Timestamps and Summaries Extension/Resources/chapter-state.js"
node --check "YouTube Timestamps and Summaries Extension/Resources/page-controls.js"
node --check "YouTube Timestamps and Summaries Extension/Resources/native-panel.js"
node --check "YouTube Timestamps and Summaries Extension/Resources/background.js"
node --test tests/js/*.test.cjs
xcodebuild -project "YouTube Timestamps and Summaries.xcodeproj" -scheme "YouTube Timestamps and Summaries" -destination 'platform=macOS' test
```

On a development Mac where this extension is enabled in Safari, keep normal development signing enabled for the Xcode test. The hosted test build is registered with Launch Services; forcing `CODE_SIGNING_ALLOWED=NO` can make Safari resolve the production bundle identifier to an unsigned DerivedData copy until a signed build is run again. Use an isolated CI machine or disposable environment for deliberately unsigned builds.
