const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const {
    createNavigationTransitionCoordinator,
    createSerialRefreshCoordinator,
    createVideoRetention,
    reduceStatusState,
    requestStatusWithRetry,
} = require("../../YouTube Timestamps and Summaries Extension/Resources/content-state.js");

function deferred() {
    let resolve;
    const promise = new Promise((nextResolve) => {
        resolve = nextResolve;
    });
    return { promise, resolve };
}

const sidebarSource = fs.readFileSync(path.resolve(
    __dirname,
    "../../YouTube Timestamps and Summaries Extension/Resources/content.js",
), "utf8");

test("only one sidebar controller starts per document across separate script contexts", () => {
    const startup = sidebarSource.slice(
        sidebarSource.indexOf("const sidebarInstanceCheck"),
        sidebarSource.indexOf("let panelHost = null;"),
    );
    const initialise = (document, registerController) => vm.runInNewContext(
        `(() => { ${startup}\nregisterController(); })();`,
        { Event, document, registerController },
    );
    const document = new EventTarget();
    const starts = [];
    initialise(document, () => starts.push("first"));
    initialise(document, () => starts.push("second"));
    initialise(document, () => starts.push("third"));
    initialise(new EventTarget(), () => starts.push("new document"));
    assert.deepEqual(starts, ["first", "new document"]);
});

test("chapter clicks update playback time without triggering video navigation reconciliation", () => {
    const controls = require("../../YouTube Timestamps and Summaries Extension/Resources/page-controls.js");
    const watchURL = "https://www.youtube.com/watch?v=NBroYHAz25s&list=example";
    const nextVideoURL = "https://www.youtube.com/watch?v=9mFfyMWGKiw&list=example";
    const navigations = [];
    const video = { currentTime: 0, readyState: 1 };
    const location = { href: watchURL };
    const historyState = { fromFeed: true };
    const history = {
        state: historyState,
        replaceState(state, _title, url) {
            assert.equal(state, historyState);
            location.href = String(url);
        },
    };
    const context = vm.createContext({
        URL,
        window: { location, history, setTimeout() {} },
        document: { querySelector: (selector) => selector === "video" ? video : null },
        lastObservedURL: watchURL,
        currentVideoKey: "NBroYHAz25s",
        getVideoKey: () => new URL(location.href).searchParams.get("v"),
        scheduleActiveChapterSync() {},
        navigationTransition: { shouldHoldUI: () => false },
        handleNavigationChange: () => navigations.push(location.href),
    });
    vm.runInContext([
        sidebarSource.slice(sidebarSource.indexOf("function buildTimestampHref("), sidebarSource.indexOf("async function reconcilePanel(")),
        sidebarSource.slice(sidebarSource.indexOf("function checkForNavigationURLChange("), sidebarSource.indexOf("async function init(")),
    ].join("\n"), context);

    const chapter = {
        matches: (selector) => selector === "[data-seconds]",
        getAttribute: () => "94",
    };
    const clickChapter = controls.createPageControlHandler({ jumpToTime: context.jumpToTime });
    assert.equal(clickChapter({ target: chapter, preventDefault() {}, stopPropagation() {} }), true);
    assert.equal(video.currentTime, 94);
    assert.equal(location.href, `${watchURL}&t=94s`);
    context.checkForNavigationURLChange();
    assert.deepEqual(navigations, []);

    location.href = nextVideoURL;
    context.jumpToTime(16);
    assert.equal(video.currentTime, 94);
    context.checkForNavigationURLChange();
    assert.deepEqual(navigations, [nextVideoURL]);
});

test("visibility schedules one sidebar reconciliation and window focus only checks settings", () => {
    const calls = [];
    const document = { hidden: false };
    const state = { statusChecking: false };
    const context = vm.createContext({
        document,
        state,
        window: { location: { href: "watch" } },
        lastObservedURL: "watch",
        navigationTransition: { shouldHoldUI: () => false },
        isWatchPage: () => true,
        refreshStatusInBackground: () => { calls.push("status"); state.statusChecking = true; },
        refreshChapterPreference: () => calls.push("preference"),
        scheduleNativePanelRefresh: () => calls.push("reconcile"),
    });
    vm.runInContext(sidebarSource.slice(
        sidebarSource.indexOf("function handlePageVisibility("),
        sidebarSource.indexOf("function rememberNavigationData("),
    ), context);

    context.handlePageVisibility();
    context.refreshVisibleProviderStatus();
    assert.deepEqual(calls, ["reconcile", "status", "preference"]);

    document.hidden = true;
    state.statusChecking = false;
    context.handlePageVisibility();
    assert.deepEqual(calls, ["reconcile", "status", "preference"]);

    document.hidden = false;
    context.handlePageVisibility();
    assert.deepEqual(calls, ["reconcile", "status", "preference", "reconcile", "status"]);
    assert.match(sidebarSource, /addEventListener\("focus", refreshVisibleProviderStatus\)/);
});

test("an unchanged Summary keeps its rendered nodes while native tab updates still run", () => {
    const writes = [];
    let activeContent = "Original summary";
    let tabSyncs = 0;
    const root = { set innerHTML(markup) { writes.push(markup); } };
    const context = vm.createContext({
        panelHost: { shadowRoot: root, hidden: false, dataset: { ytsPlacement: "native" } },
        extensionBodyTab: () => "summary",
        renderedPanelMarkup: new WeakMap(),
        nativePanel: {
            selectedExtensionTab: () => "summary",
            syncTabs: () => { tabSyncs += 1; },
        },
        attachPanelControlListeners() {},
        requestAnimationFrame() {},
        renderActiveContent: () => activeContent,
        captureRenderScrollState: () => null,
        restoreRenderScrollState() {},
        syncActiveChapterTracker() {},
    });
    vm.runInContext(sidebarSource.slice(
        sidebarSource.indexOf("function render(nativeMount)"),
        sidebarSource.indexOf("async function performChapterPreferenceRefresh("),
    ), context);

    context.render();
    context.render();
    assert.equal(writes.length, 1);
    assert.equal(tabSyncs, 2);

    activeContent = "Updated summary";
    context.render();
    assert.equal(writes.length, 2);
    assert.match(writes[1], /Updated summary/);
});

test("reconciliation keeps the same Chapters host beside YouTube's current content", async () => {
    const calls = [];
    const host = { dataset: { ytsPlacement: "native" } };
    const makeContents = (panel) => ({
        after(child) {
            child.parentElement = panel;
            child.previousElementSibling = this;
        },
    });
    const mount = { panel: {} };
    mount.content = makeContents(mount.panel);
    mount.content.after(host);
    const state = { selectedSidebarTab: "timestamps", timestampsSource: "generated" };
    const context = vm.createContext({
        state,
        panelHost: host,
        isWatchPage: () => true,
        currentVideoKey: "video",
        getVideoKey: () => "video",
        syncActiveChapterTracker() {},
        sharedChapterLookup: { cancelExcept() {} },
        applyPreferredChapters: () => false,
        prefetchSharedChapters() {},
        getPanelHosts: () => [host],
        nativePanel: { getMount: () => mount, syncTabs: () => calls.push("sync") },
        getPanelMount: () => ({ type: "native", target: mount.panel, nativeMount: mount }),
        render: () => calls.push("render"),
        autogenerateAnalysisInBackground() {},
    });
    vm.runInContext([
        sidebarSource.slice(sidebarSource.indexOf("function isPanelPlaced("), sidebarSource.indexOf("function removePanel(")),
        sidebarSource.slice(sidebarSource.indexOf("async function reconcilePanel("), sidebarSource.indexOf("async function ensurePanel(")),
    ].join("\n"), context);

    await context.reconcilePanel();
    assert.deepEqual(calls, ["sync"]);

    host.previousElementSibling = {};
    await context.reconcilePanel();
    assert.deepEqual(calls, ["sync", "sync"]);

    mount.panel = {};
    mount.content = makeContents(mount.panel);
    await context.reconcilePanel();
    assert.equal(context.panelHost, host);
    assert.equal(host.parentElement, mount.panel);
    assert.equal(host.previousElementSibling, mount.content);
    assert.equal(state.timestampsSource, "generated");
    assert.deepEqual(calls, ["sync", "sync", "render"]);
});

test("failed status refresh preserves the last valid capabilities and settings", () => {
    const previous = {
        appleIntelligenceAvailable: true,
        codexConnected: true,
        selectedProviderConnected: true,
        timestampsAvailable: true,
        summaryAvailable: true,
        providerError: "",
        settings: {
            providerID: "openaiCodex",
            modelID: "gpt-6.2-sol",
            summaryEngine: "selectedModel",
        },
    };

    const result = reduceStatusState(previous, null);

    assert.equal(result.applied, false);
    assert.equal(result.value, previous);
    assert.match(result.error, /could not refresh provider status/i);
});

test("successful status refresh derives one coherent capability snapshot", () => {
    const result = reduceStatusState({
        settings: {
            providerID: "openaiCodex",
            summaryEngine: "selectedModel",
        },
    }, {
        ok: true,
        generationMode: "selectedProvider",
        isConfigured: true,
        timestampsAvailable: false,
        summaryAvailable: true,
        appleIntelligence: { isConfigured: true },
        codex: { connected: false, error: "" },
        grok: { connected: false, error: "" },
        settings: {
            providerID: "openaiCodex",
            summaryEngine: "appleIntelligence",
            providerConnected: false,
        },
    });

    assert.equal(result.applied, true);
    assert.deepEqual(result.value, {
        generationMode: "selectedProvider",
        appleIntelligenceAvailable: true,
        codexConnected: false,
        timestampsAvailable: false,
        selectedProviderConnected: false,
        summaryAvailable: true,
        providerError: "",
        statusError: "",
        settings: {
            providerID: "openaiCodex",
            summaryEngine: "appleIntelligence",
            providerConnected: false,
        },
    });
});

test("status refresh coordinator serializes overlap and runs one queued refresh", async () => {
    const requests = [deferred(), deferred()];
    let callCount = 0;
    let activeCount = 0;
    let maximumActiveCount = 0;
    const coordinator = createSerialRefreshCoordinator(async () => {
        const requestIndex = callCount;
        callCount += 1;
        activeCount += 1;
        maximumActiveCount = Math.max(maximumActiveCount, activeCount);
        const value = await requests[requestIndex].promise;
        activeCount -= 1;
        return value;
    });

    const first = coordinator.request();
    const second = coordinator.request();
    assert.equal(first, second);
    assert.equal(callCount, 1);

    requests[0].resolve("old");
    await Promise.resolve();
    await Promise.resolve();
    assert.equal(callCount, 2);

    requests[1].resolve("latest");
    assert.equal(await first, "latest");
    assert.equal(maximumActiveCount, 1);
    assert.equal(coordinator.isRefreshing(), false);
});

test("navigation transition holds outgoing UI until finish or bounded recovery", () => {
    let now = 1_000;
    const transition = createNavigationTransitionCoordinator(3_000, () => now);

    assert.equal(transition.shouldHoldUI(), false);
    transition.begin();
    assert.equal(transition.shouldHoldUI(), true);

    now = 3_999;
    assert.equal(transition.shouldHoldUI(), true);
    transition.complete();
    assert.equal(transition.shouldHoldUI(), false);

    transition.begin();
    now = 7_000;
    assert.equal(transition.shouldHoldUI(), false);
});

test("video retention evicts one complete least-recently-used video session", () => {
    const evicted = [];
    const retention = createVideoRetention(3, (videoKey) => evicted.push(videoKey));

    retention.touch("video-a");
    retention.touch("video-b");
    retention.touch("video-c");
    retention.touch("video-a");
    retention.touch("video-d");

    assert.deepEqual(retention.keys(), ["video-c", "video-a", "video-d"]);
    assert.deepEqual(evicted, ["video-b"]);
});

test("video retention keeps active work even when temporarily above its limit", () => {
    const evicted = [];
    const retention = createVideoRetention(2, (videoKey) => evicted.push(videoKey));

    retention.touch("video-a");
    retention.touch("video-b");
    retention.touch("video-c", new Set(["video-a", "video-b", "video-c"]));
    assert.deepEqual(retention.keys(), ["video-a", "video-b", "video-c"]);

    retention.prune(new Set(["video-c"]));
    assert.deepEqual(retention.keys(), ["video-b", "video-c"]);
    assert.deepEqual(evicted, ["video-a"]);
});

test("status request retries timeouts with a short backoff and returns the first real answer", async () => {
    const delays = [];
    const retries = [];
    let calls = 0;
    const result = await requestStatusWithRetry({
        request: async () => {
            calls += 1;
            if (calls < 3) {
                throw new Error("Timed out after 20 seconds.");
            }
            return { ok: true, isConfigured: false };
        },
        sleep: async (ms) => { delays.push(ms); },
        maxAttempts: 3,
        retryDelayMs: 1000,
        onRetry: (error, attempt) => retries.push([error.message, attempt]),
    });

    assert.equal(calls, 3);
    assert.deepEqual(delays, [1000, 2000]);
    assert.deepEqual(retries, [
        ["Timed out after 20 seconds.", 1],
        ["Timed out after 20 seconds.", 2],
    ]);
    assert.equal(result.transientFailure, false);
    assert.equal(result.attempts, 3);
    assert.deepEqual(result.response, { ok: true, isConfigured: false });
});

test("status request treats a missing background answer as transient", async () => {
    let calls = 0;
    const result = await requestStatusWithRetry({
        request: async () => {
            calls += 1;
            return calls === 1 ? undefined : { ok: true };
        },
        sleep: async () => {},
    });

    assert.equal(calls, 2);
    assert.equal(result.transientFailure, false);
    assert.deepEqual(result.response, { ok: true });
});

test("status request does not retry a definitive failure from the native host", async () => {
    let calls = 0;
    const result = await requestStatusWithRetry({
        request: async () => {
            calls += 1;
            return { ok: false, error: "Native host rejected the request." };
        },
        sleep: async () => { throw new Error("should not sleep"); },
    });

    assert.equal(calls, 1);
    assert.equal(result.transientFailure, false);
    assert.equal(result.response.error, "Native host rejected the request.");
});

test("status request gives up after the bounded attempts with a retryable failure", async () => {
    let calls = 0;
    const delays = [];
    const result = await requestStatusWithRetry({
        request: async () => {
            calls += 1;
            throw new Error("Timed out after 20 seconds.");
        },
        sleep: async (ms) => { delays.push(ms); },
        maxAttempts: 3,
        retryDelayMs: 1000,
    });

    assert.equal(calls, 3);
    assert.deepEqual(delays, [1000, 2000]);
    assert.equal(result.transientFailure, true);
    assert.deepEqual(result.response, { ok: false, error: "Timed out after 20 seconds." });
    assert.equal(reduceStatusState({}, result.response).applied, false);
});

test("panel shows a neutral checking state until a definitive provider status arrives", () => {
    const fs = require("node:fs");
    const path = require("node:path");
    const contentSource = fs.readFileSync(path.resolve(
        __dirname,
        "../../YouTube Timestamps and Summaries Extension/Resources/content.js",
    ), "utf8");

    assert.match(contentSource, /statusKnown: false,/);
    assert.match(
        contentSource,
        /function renderActiveContent\(tab\) \{[\s\S]{0,700}if \(statusGatesActiveTab && !state\.statusKnown\) \{\s*return renderStatusPendingState\(\);/,
    );
    assert.match(contentSource, /Checking provider status\.\.\./);
    assert.match(contentSource, /data-retry-status>Try Again</);
    assert.match(
        contentSource,
        /contentState\.requestStatusWithRetry\(\{[\s\S]{0,200}type: "ai:getStatus"/,
    );
    assert.match(
        contentSource,
        /Object\.assign\(state, statusResult\.value\);\s*state\.statusKnown = true;/,
    );
    assert.match(contentSource, /retryStatus: \(\) => \{ refreshStatusInBackground\(\); \}/);
});


test("Gemini errors come from the selected provider while Apple summaries remain available", () => {
    const result = reduceStatusState({}, {
        ok: true,
        appleIntelligence: { isConfigured: true },
        timestampsAvailable: false,
        summaryAvailable: true,
        codex: { connected: false, error: "Wrong provider error" },
        gemini: { connected: false, error: "The Gemini API key could not be read from Keychain." },
        settings: { providerID: "googleGemini", providerConnected: false, summaryEngine: "appleIntelligence" },
    });
    assert.equal(result.value.providerError, "The Gemini API key could not be read from Keychain.");
    assert.equal(result.value.summaryAvailable, true);
    assert.equal(result.value.timestampsAvailable, false);
});
