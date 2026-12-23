const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const shared = require("../../YouTube Timestamps and Summaries Extension/Resources/shared-chapters.js");
const chapterState = require("../../YouTube Timestamps and Summaries Extension/Resources/chapter-state.js");
const fixture = require("../fixtures/shared-chapters-9mFfyMWGKiw.json");
const contentSource = fs.readFileSync(path.resolve(__dirname, "../../YouTube Timestamps and Summaries Extension/Resources/content.js"), "utf8");
const videoKey = fixture.videoId;
const response = (document = fixture) => ({ ok: true, found: true, videoId: document.videoId, chapters: document.chapters });
const clone = (value) => JSON.parse(JSON.stringify(value));
const makeLookup = (request, extra = {}) => shared.createLookup({ request, ...extra });

test("published example supplies all 19 shared chapters without a comment payload", () => {
    const result = shared.parseDocument(response(), videoKey, 4000);
    assert.equal(result.chapters.length, 19);
    assert.deepEqual(result.chapters[0], { time: "00:00", seconds: 0, label: "UFC Saudi Arabia Betting Preview & 2026 Profit Update" });
    assert.equal(result.chapters.at(-1).time, "58:47");
    assert.equal(result.chapters.at(-1).seconds, 3527);
});

test("shared records preserve nonzero timestamps and hours without shifting", () => {
    const result = shared.parseDocument(response({ videoId: videoKey, chapters: [
        { startSeconds: 1, title: "First" }, { startSeconds: 9360, title: "Last" },
    ] }), videoKey, 10000);
    assert.deepEqual(result.chapters, [
        { time: "00:01", seconds: 1, label: "First" }, { time: "2:36:00", seconds: 9360, label: "Last" },
    ]);
});

test("malformed, duplicate, out-of-range and wrong-video records cannot be displayed", () => {
    for (const row of [{ startSeconds: -1, title: "Bad" }, { startSeconds: 0, title: "Duplicate" },
        { startSeconds: 2.5, title: "Fraction" }, { startSeconds: "2", title: "String" },
        { startSeconds: 3599999, title: "Too late" }, { startSeconds: 2, title: "" },
        { startSeconds: 2, title: "New\nline" }]) {
        const invalid = clone(fixture); invalid.chapters[1] = row;
        assert.equal(shared.parseDocument(response(invalid), videoKey), null);
    }
    assert.equal(shared.parseDocument(response(), "abcdefghijk"), null);
    assert.equal(shared.parseDocument(response(), videoKey, 1), null);
    assert.equal(shared.parseDocument({ ok: true, found: false }, videoKey), null);
    assert.equal(shared.parseDocument({ ...response(), chapters: [] }, videoKey), null);
});

test("concurrent consumers share a native lookup, cached independently of model settings", async () => {
    let calls = 0;
    const lookup = makeLookup(async (key) => { calls++; assert.equal(key, videoKey); return response(); });
    const [one, two] = await Promise.all([lookup.get(videoKey), lookup.get(videoKey)]);
    assert.equal(one, two);
    assert.equal(one.chapters.length, 19);
    assert.equal(calls, 1);
    assert.equal(await lookup.get(videoKey), one);
    assert.equal(lookup.status(videoKey), "available");
    assert.equal(calls, 1);
});

test("missing files, network failures and deadlines fall back without generation errors", async () => {
    for (const request of [async () => ({ ok: true, found: false }), async () => ({ ok: false }), async () => { throw new Error("offline"); }]) {
        const lookup = makeLookup(request);
        assert.equal(await lookup.get(videoKey), null);
        assert.equal(lookup.status(videoKey), "unavailable");
    }
    const deadline = makeLookup(() => new Promise(() => {}), { timeoutMs: 10 });
    assert.equal(await deadline.get(videoKey), null);
    assert.equal(deadline.status(videoKey), "unavailable");
});

test("invalid IDs are rejected before a request and old lookups cannot refill a cache", async () => {
    let calls = 0;
    let resolveOld;
    const lookup = makeLookup(() => { calls++; return new Promise((resolve) => { resolveOld = resolve; }); });
    assert.equal(await lookup.get("../../secret"), null);
    assert.equal(calls, 0);
    const pending = lookup.get(videoKey);
    await Promise.resolve();
    lookup.cancelExcept("abcdefghijk");
    assert.equal(await pending, null);
    resolveOld(response());
    await Promise.resolve();
    assert.equal(lookup.peek(videoKey), undefined);
    assert.equal(lookup.status(videoKey), "unknown");
});

// Exercise the production generation gate with simulated page state, not a copy of its logic.
function requestHarness({ found = false, navigate = false, kind = "timestamps", preference = "preferShared", channel = "unavailable", delayLookup = false, connected = true, override = "", cachedGenerated = false, cachedSummary = false, completeGeneration = false, delayGeneration = false, sessionStorage } = {}) {
    const gate = contentSource.slice(contentSource.indexOf("async function requestGeneration(kind)"), contentSource.indexOf("async function generate(kind)"));
    const sourceSelection = contentSource.slice(contentSource.indexOf("function chapterGenerationSurfaceAvailable("), contentSource.indexOf("function getYTCfg("));
    const footer = contentSource.slice(contentSource.indexOf("function chapterSourceSwitch("), contentSource.indexOf("function renderResultCaption("));
    const preferenceRefresh = contentSource.slice(contentSource.indexOf("async function performChapterPreferenceRefresh("), contentSource.indexOf("let chapterPreferenceRequest"));
    const statusRefresh = contentSource.slice(contentSource.indexOf("async function performStatusRefresh("), contentSource.indexOf("const statusRefreshCoordinator ="));
    const sourceOverride = contentSource.slice(contentSource.indexOf("function normalizedChapterSourceOverride("), contentSource.indexOf("function nativeChapterDetection("));
    const cachePrefix = contentSource.slice(contentSource.indexOf("function videoGenerationCachePrefix("), contentSource.indexOf("function protectedVideoSessionKeys("));
    const selectTab = contentSource.slice(contentSource.indexOf("async function handleTabSelection("), contentSource.indexOf("function resetTimestampResultForChapterSourceChange("));
    const switchSource = contentSource.slice(contentSource.indexOf("async function switchVideoChapterSource("), contentSource.indexOf("async function maybeGenerateSummary("));
    const calls = [];
    const state = {
        isLoading: {}, errors: {}, debug: {}, generationDurationsMs: {}, generationEngineLabels: {},
        selectedSidebarTab: "", timestampsText: "", statusKnown: true,
        chapterPreferenceKnown: true, chapterPreference: preference, settings: {},
    };
    let currentVideoKey = videoKey;
    let updatedPreference = preference;
    let reportedPreference = preference;
    let generationStarted;
    const started = new Promise((resolve) => { generationStarted = resolve; });
    let finishGeneration;
    let finishLookup;
    const lookup = makeLookup(async () => {
        calls.push("lookup");
        if (navigate) currentVideoKey = "other-video";
        if (delayLookup) return new Promise((resolve) => { finishLookup = resolve; });
        return found ? response() : { ok: true, found: false };
    });
    const context = vm.createContext({ state, currentVideoKey, getVideoKey: () => currentVideoKey, document: { hidden: false },
        defaultActiveTab: () => "timestamps", panelHost: null,
        window: { sessionStorage }, isWatchPage: () => true, ensurePanel: async () => {},
        canStartGeneration: () => connected, activeText: () => state.timestampsText, watchVideoKey: () => currentVideoKey,
        canGenerateTimestamps: () => connected, cachedGenerationResult: () => cachedGenerated ? { text: "00:00 Generated" } : null,
        generationResultCacheKey: () => "cache-key", clearPendingGeneration() {}, logDebug() {},
        isTimestampTab: (tab) => tab === "timestamps",
        transcriptOrchestrator: { status: () => "available" },
        chapterState, normalizedChapterPreference: chapterState.normalizedChapterPreference,
        sidebarSelectionByVideoKey: new Map(override ? [[videoKey, { "chapter-source": override }]] : []),
        nativeChapterDetectionStatus: () => channel,
        hasNativeYouTubeChapters: () => channel === "available",
        nativeChaptersForVideo: () => channel === "available" ? [{ time: "00:00", label: "Channel intro" }] : [],
        nativeChaptersText: (chapters) => chapters.map(({ time, label }) => `${time} ${label}`).join("\n"),
        sharedChapterLookup: lookup, sharedChapterRequests: new Map(), scheduleNativePanelRefresh: () => {},
        contentState: {
            requestStatusWithRetry: async () => ({ response: { ok: true } }),
            reduceStatusState: () => ({ applied: true, value: { settings: { chapterPreference: reportedPreference } } }),
        },
        sendMessageWithTimeout: async ({ type }) => {
            assert.equal(type, "ai:getChapterPreference");
            return { ok: true, chapterPreference: updatedPreference };
        },
        autogenerateAnalysisInBackground() {},
        sleep: async () => {}, STATUS_REQUEST_MAX_ATTEMPTS: 1, STATUS_REQUEST_RETRY_DELAY_MS: 0,
        STATUS_REQUEST_TIMEOUT_MS: 100,
        nativePanel: { syncTabs() {}, getMount: () => null, cancelTranscriptRestore() {}, restoreTranscriptOnMount() {}, clearDismissTimeout() {} }, prefetchTranscript() {},
        resetTimestampResultForChapterSourceChange: () => {
            state.timestampsSource = "";
            state.timestampsText = "";
        },
        render: () => {}, maybeGenerateSummary: async () => {},
        restoreCachedGenerationText: (_key, tab) => {
            if (tab === "summary" && cachedSummary && !state.summaryText) {
                state.summaryText = "Cached summary";
                return true;
            }
            if (tab !== "timestamps" || !cachedGenerated || state.timestampsText) return false;
            state.timestampsSource = "generated";
            state.timestampsText = "00:00 Generated";
            return true;
        },
        generationRequestDeduplicator: { isActive: () => false, run: async (_, task) => task() },
        generate: async () => {
            calls.push("generate");
            if (delayGeneration) {
                state.isLoading.timestamps = true;
                generationStarted();
                await new Promise((resolve) => { finishGeneration = resolve; });
                state.isLoading.timestamps = false;
            }
            if (completeGeneration || delayGeneration) {
                state.timestampsSource = "generated";
                state.timestampsText = "00:00 Generated";
            }
        },
    });
    const sourceIDs = contentSource.match(/^const DISPLAYED_CHAPTER_SOURCES = .*;$/m)[0];
    vm.runInContext([sourceIDs, sourceOverride, cachePrefix, sourceSelection, gate, preferenceRefresh, statusRefresh, footer, selectTab, switchSource].join("\n"), context);
    return {
        calls, state, run: () => context.requestGeneration(kind),
        selectTab: (tab) => context.handleTabSelection(tab),
        switchSource: (source) => context.switchVideoChapterSource(source),
        selectTranscript: () => context.selectSidebarTab("transcript"),
        restoreTab: (key = videoKey) => context.restoreSidebarTab(key),
        applyChapterSource: () => context.applyPreferredChapters(videoKey),
        finishLookup: () => finishLookup(found ? response() : { ok: true, found: false }),
        setChannel: (status) => { channel = status; },
        updatePreference: (value) => {
            updatedPreference = value;
            return context.performChapterPreferenceRefresh();
        },
        statusReportsPreference: (value) => {
            reportedPreference = value;
            return context.performStatusRefresh();
        },
        setHidden: (hidden) => { context.document.hidden = hidden; },
        generationStarted: started,
        finishGeneration: () => finishGeneration(),
        discoverExisting: () => context.prefetchSharedChapters(videoKey),
        footer: () => context.chapterSourceSwitch("timestamps"),
        reportGenerationFailure: () => context.beginGeneratedChapterFallback(videoKey, "timestamps"),
    };
}

test("found shared chapters prevent transcript and provider generation", async () => {
    const page = requestHarness({ found: true });
    await page.run();
    assert.deepEqual(page.calls, ["lookup"]);
});

test("Shared-first waits for the lookup even when Channel chapters are ready", async () => {
    const page = requestHarness({ found: true, channel: "available", delayLookup: true });
    const pending = page.run();
    await Promise.resolve();
    assert.equal(page.state.timestampsText, "");
    assert.deepEqual(page.calls, ["lookup"]);
    page.finishLookup();
    await pending;
    assert.equal(page.state.timestampsSource, "sharedChapters");
    assert.deepEqual(page.calls, ["lookup"]);
});

test("Shared-first uses Channel chapters on a miss and does not wait on Channel for a Shared hit", async () => {
    const missed = requestHarness({ channel: "available" });
    await missed.run();
    assert.equal(missed.state.timestampsSource, "youtubeChapters");
    assert.deepEqual(missed.calls, ["lookup"]);

    const found = requestHarness({ found: true, channel: "pending" });
    await found.run();
    assert.equal(found.state.timestampsSource, "sharedChapters");
});

test("Channel-first prefers Channel chapters and reuses a Shared hit if Channel discovery finds nothing", async () => {
    const channel = requestHarness({ preference: "preferChannel", found: true, channel: "available", delayLookup: true });
    await channel.run();
    assert.equal(channel.state.timestampsSource, "youtubeChapters");
    assert.deepEqual(channel.calls, ["lookup"]);
    assert.equal(channel.footer(), null);
    channel.finishLookup();
    await channel.discoverExisting();
    assert.equal(channel.state.timestampsSource, "youtubeChapters");
    assert.equal(channel.footer().label, "View shared chapters");

    const shared = requestHarness({ preference: "preferChannel", found: true, channel: "pending" });
    await shared.run();
    assert.equal(shared.state.timestampsText, "");
    shared.setChannel("unavailable");
    await shared.run();
    assert.equal(shared.state.timestampsSource, "sharedChapters");
    assert.deepEqual(shared.calls, ["lookup"]);
});

test("the footer follows every Settings order and loops back to the first source", async () => {
    const routes = [
        ["preferShared", ["sharedChapters", "youtubeChapters", "generated"], ["native", "generated", "shared"]],
        ["preferChannel", ["youtubeChapters", "sharedChapters", "generated"], ["shared", "generated", "native"]],
        ["alwaysGenerate", ["generated", "sharedChapters", "youtubeChapters"], ["shared", "native", "generated"]],
    ];
    for (const [preference, visits, next] of routes) {
        const page = requestHarness({ preference, found: true, channel: "available" });
        page.state.timestampsText = "00:00 Current chapters";
        await page.discoverExisting();
        assert.deepEqual(visits.map((source) => {
            page.state.timestampsSource = source;
            return page.footer().source;
        }), next);
    }
});

test("the footer skips missing sources and offers cached generated chapters while disconnected", async () => {
    const page = requestHarness({ cachedGenerated: true, connected: false });
    page.state.timestampsText = "00:00 Current chapters";
    page.state.timestampsSource = "sharedChapters";
    assert.equal(page.footer().label, "View generated chapters");

    const onlySource = requestHarness({ connected: false });
    onlySource.state.timestampsSource = "sharedChapters";
    assert.equal(onlySource.footer(), null);
});

function makeSessionStorage() {
    const storage = new Map();
    return {
        getItem: (key) => storage.get(key) ?? null,
        setItem: (key, value) => storage.set(key, value),
        removeItem: (key) => storage.delete(key),
    };
}

test("the selected generated chapters survive tab switching and a recreated sidebar", async () => {
    const sessionStorage = makeSessionStorage();
    const options = { preference: "preferChannel", channel: "available", sessionStorage };
    const page = requestHarness({ ...options, completeGeneration: true });
    await page.selectTab("timestamps");
    assert.equal(page.state.timestampsSource, "youtubeChapters");
    assert.equal(await page.switchSource("generated"), true);
    await new Promise(setImmediate);
    assert.equal(page.state.timestampsSource, "generated");

    await page.selectTab("summary");
    await page.selectTab("timestamps");
    assert.equal(page.state.timestampsSource, "generated");
    assert.equal(page.calls.filter((call) => call === "generate").length, 1);

    const restored = requestHarness({ ...options, cachedGenerated: true });
    await restored.selectTab("timestamps");
    assert.equal(restored.state.timestampsSource, "generated");
    assert.deepEqual(restored.calls, []);

    assert.equal(await restored.switchSource("native"), true);
    const channel = requestHarness({ ...options, cachedGenerated: true });
    await channel.selectTab("timestamps");
    assert.equal(channel.state.timestampsSource, "youtubeChapters");
});

test("all chapter sources and sidebar tab selections restore independently", async () => {
    for (const [source, displayed] of [["native", "youtubeChapters"], ["shared", "sharedChapters"], ["generated", "generated"]]) {
        for (const tab of ["timestamps", "summary", "transcript"]) {
            const options = { found: true, channel: "available", cachedGenerated: true, sessionStorage: makeSessionStorage() };
            const page = requestHarness({ ...options, preference: "preferChannel" });
            await page.selectTab("timestamps");
            await page.discoverExisting();
            assert.equal(await page.switchSource(source), true);
            if (tab === "transcript") page.selectTranscript();
            else await page.selectTab(tab);

            const restored = requestHarness({ ...options, cachedSummary: true, preference: source === "native" ? "preferShared" : "preferChannel" });
            restored.restoreTab("abcdefghijk");
            assert.equal(restored.state.selectedSidebarTab, "");
            restored.restoreTab();
            assert.equal(restored.state.selectedSidebarTab, tab);

            await restored.updatePreference(source === "native" ? "preferShared" : "preferChannel");
            await restored.statusReportsPreference("alwaysGenerate");
            await restored.discoverExisting();
            assert.equal(restored.state.timestampsSource, displayed);
            if (tab === "summary") {
                assert.equal(restored.state.selectedSidebarTab, "summary");
                assert.equal(restored.state.summaryText, "Cached summary");
            }
            assert.ok(!restored.calls.includes("generate"));
        }
    }
});

test("a restored Shared choice waits for discovery and falls back when unavailable", async () => {
    const options = { preference: "preferChannel", channel: "available", sessionStorage: makeSessionStorage() };
    const first = requestHarness({ ...options, found: true });
    await first.selectTab("timestamps");
    await first.discoverExisting();
    assert.equal(await first.switchSource("shared"), true);

    const restored = requestHarness({ ...options, delayLookup: true });
    const pending = restored.run();
    await Promise.resolve();
    assert.equal(restored.state.timestampsText, "");
    assert.deepEqual(restored.calls, ["lookup"]);
    restored.finishLookup();
    await pending;
    assert.equal(restored.state.timestampsSource, "youtubeChapters");
    assert.deepEqual(restored.calls, ["lookup"]);
});

test("Generated-first starts without waiting for Shared or Channel chapters", async () => {
    const page = requestHarness({ preference: "alwaysGenerate", found: true, channel: "available" });
    await page.run();
    assert.deepEqual(page.calls, ["generate"]);
});

test("Generated-first uses Shared ahead of Channel when generation is unavailable", async () => {
    const shared = requestHarness({ preference: "alwaysGenerate", connected: false, found: true, channel: "available" });
    await shared.discoverExisting();
    assert.equal(shared.state.timestampsSource, "sharedChapters");
    assert.deepEqual(shared.calls, ["lookup"]);

    const channel = requestHarness({ preference: "alwaysGenerate", connected: false, channel: "available" });
    await channel.discoverExisting();
    assert.equal(channel.state.timestampsSource, "youtubeChapters");
    assert.deepEqual(channel.calls, ["lookup"]);
});

test("an automatic failure falls back while a per-video Generated choice stays explicit", async () => {
    const automatic = requestHarness({ preference: "alwaysGenerate", found: true, channel: "available" });
    await automatic.run();
    automatic.reportGenerationFailure();
    await automatic.discoverExisting();
    assert.equal(automatic.state.timestampsSource, "sharedChapters");
    assert.deepEqual(automatic.calls, ["generate", "lookup"]);

    const explicit = requestHarness({ preference: "alwaysGenerate", override: "generated", found: true });
    await explicit.run();
    explicit.reportGenerationFailure();
    await explicit.discoverExisting();
    assert.deepEqual(explicit.calls, ["generate"]);
    assert.equal(explicit.state.timestampsText, "");
});

test("switching the saved preference updates the automatic result without leaving Summary", async () => {
    const page = requestHarness({ found: true, channel: "available" });
    await page.run();
    assert.equal(page.state.timestampsSource, "sharedChapters");
    await page.selectTab("summary");
    await page.updatePreference("preferChannel");
    assert.equal(page.state.timestampsSource, "youtubeChapters");
    assert.equal(page.state.selectedSidebarTab, "summary");
    await page.statusReportsPreference("preferShared");
    assert.equal(page.state.timestampsSource, "youtubeChapters");
    await page.updatePreference("preferShared");
    assert.equal(page.state.timestampsSource, "sharedChapters");
    assert.deepEqual(page.calls, ["lookup"]);
});

test("tab and settings refreshes keep an explicit Generated choice while its job is running and after it finishes", async () => {
    const page = requestHarness({
        preference: "preferChannel",
        channel: "available",
        found: true,
        delayGeneration: true,
    });
    await page.updatePreference("preferChannel");
    page.applyChapterSource();
    assert.equal(page.state.timestampsSource, "youtubeChapters");

    await page.switchSource("generated");
    await page.generationStarted;
    page.setHidden(true);
    await page.statusReportsPreference("alwaysGenerate");
    page.setHidden(false);
    await page.updatePreference("preferShared");
    await page.statusReportsPreference("preferChannel");
    await page.discoverExisting();

    assert.equal(page.state.chapterPreference, "preferShared");
    assert.equal(page.state.isLoading.timestamps, true);
    assert.equal(page.state.timestampsText, "");
    assert.equal(page.state.selectedSidebarTab, "timestamps");

    page.finishGeneration();
    await Promise.resolve();
    await page.statusReportsPreference("preferChannel");
    assert.equal(page.state.timestampsSource, "generated");
    assert.equal(page.state.timestampsText, "00:00 Generated");
    assert.equal(page.calls.filter((call) => call === "generate").length, 1);
});

test("a lookup miss allows normal generation, while summaries skip shared chapter lookup", async () => {
    const chapters = requestHarness();
    await chapters.run();
    assert.deepEqual(chapters.calls, ["lookup", "generate"]);
    const summary = requestHarness({ kind: "summary" });
    await summary.run();
    assert.deepEqual(summary.calls, ["generate"]);
});

test("navigation during a shared chapter check cannot launch a request for the next video", async () => {
    const page = requestHarness({ navigate: true });
    await page.run();
    assert.deepEqual(page.calls, ["lookup"]);
});

test("existing chapter discovery and shared results display without a connected provider", () => {
    const source = fs.readFileSync(path.resolve(__dirname, "../../YouTube Timestamps and Summaries Extension/Resources/content.js"), "utf8");
    const renderer = source.slice(source.indexOf("function renderActiveContent(tab)"), source.indexOf("function captureRenderScrollState("));
    const state = { selectedSidebarTab: "", timestampsText: "", statusKnown: true };
    let pending = true;
    const context = vm.createContext({ state,
        isTimestampChapterDiscoveryPending: () => pending,
        renderTimestampChapterDiscoveryState: () => "checking existing chapters",
        canGenerateTimestamps: () => false, canGenerateSummary: () => false,
        renderProviderConnectionState: () => "connect provider",
        isTimestampTab: (kind) => kind === "timestamps",
        renderTimestampsResult: () => state.timestampsText,
    });
    vm.runInContext(renderer + "\nthis.render = renderActiveContent;", context);
    assert.equal(context.render("timestamps"), "checking existing chapters");
    pending = false;
    state.timestampsText = "00:00 Shared intro\n01:00 Shared topic";
    assert.equal(context.render("timestamps"), state.timestampsText);
    state.timestampsText = "";
    assert.equal(context.render("timestamps"), "connect provider");
});
