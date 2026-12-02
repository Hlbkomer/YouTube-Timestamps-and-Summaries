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
function requestHarness({ found = false, navigate = false, kind = "timestamps", preference = "preferShared", channel = "unavailable", delayLookup = false, connected = true, override = "", cachedGenerated = false } = {}) {
    const gate = contentSource.slice(contentSource.indexOf("async function requestGeneration(kind)"), contentSource.indexOf("async function generate(kind)"));
    const sourceSelection = contentSource.slice(contentSource.indexOf("function shouldGenerateChaptersInsteadOfNative("), contentSource.indexOf("function getYTCfg("));
    const footer = contentSource.slice(contentSource.indexOf("function chapterSourceSwitch("), contentSource.indexOf("function renderResultCaption("));
    const statusRefresh = contentSource.slice(contentSource.indexOf("async function performStatusRefresh("), contentSource.indexOf("const statusRefreshCoordinator ="));
    const calls = [];
    const state = {
        isLoading: {}, errors: {}, debug: {}, generationDurationsMs: {}, generationEngineLabels: {},
        timestampsText: "", statusKnown: true, settings: { chapterPreference: preference },
    };
    let currentVideoKey = videoKey;
    let updatedPreference = preference;
    let finishLookup;
    const lookup = makeLookup(async () => {
        calls.push("lookup");
        if (navigate) currentVideoKey = "other-video";
        if (delayLookup) return new Promise((resolve) => { finishLookup = resolve; });
        return found ? response() : { ok: true, found: false };
    });
    const context = vm.createContext({ state, currentVideoKey, getVideoKey: () => currentVideoKey, document: { hidden: false },
        canStartGeneration: () => connected, activeText: () => state.timestampsText, watchVideoKey: () => currentVideoKey,
        canGenerateTimestamps: () => connected, cachedGenerationResult: () => cachedGenerated ? { text: "00:00 Generated" } : null,
        generationResultCacheKey: () => "cache-key", clearPendingGeneration() {}, logDebug() {},
        isTimestampTab: (tab) => tab === "timestamps",
        transcriptOrchestrator: { status: () => "available" },
        chapterState, normalizedChapterPreference: chapterState.normalizedChapterPreference, chapterSourceOverride: () => override,
        nativeChapterDetectionStatus: () => channel,
        nativeChaptersForVideo: () => channel === "available" ? [{ time: "00:00", label: "Channel intro" }] : [],
        nativeChaptersText: (chapters) => chapters.map(({ time, label }) => `${time} ${label}`).join("\n"),
        sharedChapterLookup: lookup, sharedChapterRequests: new Map(), scheduleNativePanelRefresh: () => {},
        contentState: {
            requestStatusWithRetry: async () => ({ response: { ok: true } }),
            reduceStatusState: () => ({ applied: true, value: { settings: { chapterPreference: updatedPreference } } }),
        },
        sleep: async () => {}, STATUS_REQUEST_MAX_ATTEMPTS: 1, STATUS_REQUEST_RETRY_DELAY_MS: 0,
        nativePanel: { syncTabs() {}, getMount: () => null }, prefetchTranscript() {},
        resetTimestampResultForChapterSourceChange: () => {
            state.timestampsSource = "";
            state.timestampsText = "";
            state.activeTab = "timestamps";
            state.userSelectedTab = true;
        },
        render: () => {}, restoreCachedGenerationText: () => false,
        generationRequestDeduplicator: { isActive: () => false, run: async (_, task) => task() },
        generate: async () => calls.push("generate"),
    });
    const sourceIDs = contentSource.match(/^const DISPLAYED_CHAPTER_SOURCES = .*;$/m)[0];
    vm.runInContext([sourceIDs, sourceSelection, gate, statusRefresh, footer, "this.run = requestGeneration;"].join("\n"), context);
    return {
        calls, state, run: () => context.run(kind),
        finishLookup: () => finishLookup(found ? response() : { ok: true, found: false }),
        setChannel: (status) => { channel = status; },
        updatePreference: (value) => {
            updatedPreference = value;
            return context.performStatusRefresh();
        },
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
    page.state.activeTab = "summary";
    page.state.userSelectedTab = true;
    await page.updatePreference("preferChannel");
    assert.equal(page.state.timestampsSource, "youtubeChapters");
    assert.equal(page.state.activeTab, "summary");
    await page.updatePreference("preferShared");
    assert.equal(page.state.timestampsSource, "sharedChapters");
    assert.deepEqual(page.calls, ["lookup"]);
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
    const renderer = source.slice(source.indexOf("function renderActiveContent()"), source.indexOf("function captureRenderScrollState("));
    const state = { activeTab: "timestamps", timestampsText: "", statusKnown: true };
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
    assert.equal(context.render(), "checking existing chapters");
    pending = false;
    state.timestampsText = "00:00 Shared intro\n01:00 Shared topic";
    assert.equal(context.render(), state.timestampsText);
    state.timestampsText = "";
    assert.equal(context.render(), "connect provider");
});
