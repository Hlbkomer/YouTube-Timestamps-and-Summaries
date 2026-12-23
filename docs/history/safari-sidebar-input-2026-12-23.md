# Safari sidebar input regression

Investigated December 23, 2026 on the signed Debug build after the 1.28 release. The user reported that Chapters and Summary ignored clicks and that the sidebar could jump back while scrolling. YouTube’s Transcript tab still responded.

## What the repository recorded before

| Code or release | Related behavior |
| --- | --- |
| [April 26, 2026 checkpoint](https://github.com/Hlbkomer/YouTube-Timestamps-and-Summaries/commit/5c198fe9e6191e8bdadab7857471ce505a42b362) | `dedupePanelHosts()` kept one sidebar DOM element and removed extras. `state.ready` guarded initialization within each script instance. Separate instances could still install their own listeners and observers. |
| [1.1](https://github.com/Hlbkomer/YouTube-Timestamps-and-Summaries/commit/04e273ec75e8e15fb50dbcc4a0050d2568948210) | Deferred panel work and delegated clicks at stable page boundaries so YouTube could replace a chip row or header without leaving the controls inert. The native panel notes record a mutation feedback loop that made clicks unreliable. |
| [1.27](https://github.com/Hlbkomer/YouTube-Timestamps-and-Summaries/commit/60849928acb7a1b7a48391c437bdf35f07d7c12b) | Batched sidebar work on animation frames and stopped repeated full navigation to the same video from the feed. |
| [1.28](https://github.com/Hlbkomer/YouTube-Timestamps-and-Summaries/commit/87fd72f27db3f55eb0ba2f9eef7f40488aed4f6e) | Saved the sidebar tab and chapter source independently for each video in the current Safari tab. The controller still used the per-instance `state.ready` check and host deduplication. |

The history confirms earlier dead clicks, duplicate hosts and duplicate navigations. The December 23 live trace provides the first evidence found in this review of multiple sidebar controllers competing within the same document. The Safari injection trigger remains undetermined.

## What the live trace showed

- One enabled extension was registered. Three diagnostic listeners on the affected page saw the same trusted Summary click. The extension accepted the click and rendered Summary. About 200 ms later, all three listeners reported Chapters selected again.
- Running the production click path in a stable WebKit fixture switched tabs successfully. With three controller instances and a simulated YouTube panel update, reconciliation put Chapters back after the Summary click. Each instance had its own selection and could update the same visible sidebar.
- Separate WebKit comparisons also reproduced two regressions in the post-1.28 Debug changes. Moving the host after YouTube inserted an unrelated sibling reset its scroll offset from 90 to 0. Switching to a second shell while the original was still usable detached the focused Summary button. The 1.27 and 1.28 snapshots held their original host and focus in those fixtures.

## Current behavior

- The watch-page startup check uses a cancelable DOM event before installing click listeners, observers or timers. An existing controller can answer from a separate WebKit script world. A new document can start its own controller.
- The sidebar stays in its current visible, valid shell. A neighboring native element can appear without moving the host. A replacement shell is used when the current one is hidden or no longer qualifies.
- The sidebar body sits beside YouTube’s content container, so an input-disabled native content subtree cannot block extension rows. Chapters and Summary use extension click handlers. Transcript follows YouTube’s native click path.
- The selected sidebar tab and selected chapter source are maintained independently. A real seek can update the shareable timestamp without running video navigation. An explicit source choice survives a Safari tab switch and takes precedence over the app’s default order.

The active implementation and constraints are in [Native YouTube Panel Integration](../native-panel-integration.md).

## Verification recorded

- The automated startup test passed across separate JavaScript contexts sharing one document, and a fresh document started independently. An isolated WebKit test with three script worlds started exactly one controller. In the repeated-injection fixture, Summary stayed selected after reconciliation.
- In the live Safari retest with the guard, Chapters stayed selected and a chapter-row click reached the extension. The user then confirmed the sidebar worked on the normal signed Debug build. The temporary input trace was excluded from that build.
- All 180 JavaScript tests and the signed Debug Xcode suite passed. The broader [Safari regression checklist](../native-panel-integration.md#regression-checklist) remains the reference for pre-release testing.

If a similar report returns, compare the state immediately after a real click with the state after the next panel update. A successful click can be overwritten before the user sees it. A synthetic click on a static fixture can verify routing. Testing real pointer input and repeat initialization covers the failures recorded here.
