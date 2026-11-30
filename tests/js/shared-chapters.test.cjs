const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const shared = require("../../YouTube Timestamps and Summaries Extension/Resources/shared-chapters.js");
const fixture = require("../fixtures/shared-chapters-9mFfyMWGKiw.json");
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
function requestHarness({ found = false, navigate = false, kind = "timestamps" } = {}) {
    const source = fs.readFileSync(path.resolve(__dirname, "../../YouTube Timestamps and Summaries Extension/Resources/content.js"), "utf8");
    const gate = source.slice(source.indexOf("async function requestGeneration(kind)"), source.indexOf("async function generate(kind)"));
    const calls = [];
    const state = { isLoading: {}, timestampsText: "" };
    let currentVideoKey = videoKey;
    const context = vm.createContext({ state, currentVideoKey, getVideoKey: () => currentVideoKey,
        canStartGeneration: () => true, activeText: () => state.timestampsText, watchVideoKey: () => currentVideoKey,
        prefetchSharedChapters: async () => { calls.push("lookup"); if (navigate) currentVideoKey = "other-video"; },
        shouldWaitForNativeChapterDetection: () => false, applyNativeChaptersIfAvailable: () => false,
        applySharedChaptersIfAvailable: () => { if (found) state.timestampsText = "00:00 Existing\n01:00 Chapters"; return found; },
        render: () => {}, restoreCachedGenerationText: () => false,
        generationRequestDeduplicator: { isActive: () => false, run: async (_, task) => task() },
        generate: async () => calls.push("generate"),
    });
    vm.runInContext(gate + "\nthis.run = requestGeneration;", context);
    return { calls, run: () => context.run(kind) };
}

test("found shared chapters prevent transcript and provider generation", async () => {
    const page = requestHarness({ found: true });
    await page.run();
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
