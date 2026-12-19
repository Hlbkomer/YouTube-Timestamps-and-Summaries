const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const resources = "../../YouTube Timestamps and Summaries Extension/Resources";
const { providerVideoMetadata } = require(`${resources}/youtube-helpers.js`);

const {
    automaticGenerationKinds,
    createJobPoller,
    createRequestDeduplicator,
    generationRequestIsCurrent,
    generationKindForTab,
    generationTimeoutForTranscript,
    invalidateGenerationIDs,
    transcriptForGeneration,
} = require(`${resources}/generation-orchestrator.js`);

function chapterGenerationHarness({ player = {}, initialResponse = null, onPoll } = {}) {
    const source = fs.readFileSync(path.resolve(__dirname, resources, "content.js"), "utf8");
    const messages = [];
    const fallbacks = [];
    const polledJobs = [];
    const savedResults = new Map();
    const session = new Map();
    let clock = Date.now();
    const state = {
        generationMode: "selectedProvider", errors: {}, debug: {}, isLoading: {},
        generationDurationsMs: {}, generationEngineLabels: {}, generationIDs: { timestamps: 0, summary: 0 },
        settings: { providerID: "googleGemini", modelID: "gemini-helium", summaryEngine: "selectedModel" },
    };
    const context = vm.createContext({
        state,
        Date: class extends Date { static now() { return clock; } },
        window: { sessionStorage: {
            getItem: (key) => session.get(key),
            setItem: (key, value) => session.set(key, value),
            removeItem: (key) => session.delete(key),
        } },
        document: {
            querySelector: (selector) => {
                if (player.ad && selector.includes(":not(.ad-showing)")) return null;
                return {
                    closest: () => player.videoID && { getAttribute: () => player.videoID },
                    querySelector: () => ({ duration: player.duration }),
                };
            },
        },
        getPlayerResponse: () => player.response,
        getInitialPlayerResponse: () => initialResponse,
        getVideoKey: () => "test-video",
        isCurrentGeneration: (_, kind, id) => state.generationIDs[kind] === id,
        sleep: () => assert.fail("A generation job must start without waiting for duration"),
        canStartGeneration: () => true,
        shouldWaitForChapterDiscovery: () => false,
        applyPreferredChapters: () => false,
        restoreCachedGenerationText: () => false,
        transcriptOrchestrator: { get: async () => ({ text: "[00:00] Intro", languageCode: "en" }) },
        generationKindForTab,
        generationTimeoutForTranscript,
        transcriptForGeneration,
        providerVideoMetadata,
        logDebug: () => {},
        render: () => {},
        rememberGeneratedText: (key, text, metadata) => savedResults.set(key, { text, ...metadata }),
        beginGeneratedChapterFallback: (videoKey, kind) => fallbacks.push([videoKey, kind]),
        refreshStatus: async () => {},
        sendMessageWithTimeout: async (message) => {
            messages.push(message);
            return { ok: true, jobId: "test-job" };
        },
        pollGenerationJob: async (_kind, _video, _generation, jobID) => {
            polledJobs.push(jobID);
            return onPoll ? onPoll(state) : { stale: true };
        },
    });
    vm.runInContext([
        ...source.match(/^const (?:PENDING_GENERATION_\w+|MIN_GENERATION_TIMEOUT_MS) = .*;$/gm),
        source.slice(source.indexOf("function playerResponseForVideo("), source.indexOf("function liveNativeChapters(")),
        source.slice(source.indexOf("function generationSelection("), source.indexOf("function videoGenerationCachePrefix(")),
        source.slice(source.indexOf("function readPendingGeneration("), source.indexOf("function formatGenerationDuration(")),
        source.slice(source.indexOf("async function generate(kind)"), source.indexOf("function parseTimestamps(text)")),
    ].join("\n"), context);
    return {
        messages, state, savedResults, fallbacks, polledJobs, generate: context.generate,
        advanceClock: (milliseconds) => { clock += milliseconds; },
    };
}

test("Chapters uses the matching initial duration while an ad holds the player", async () => {
    const harness = chapterGenerationHarness({
        player: { ad: true, duration: 15 },
        initialResponse: { videoDetails: { videoId: "test-video", lengthSeconds: "1154" } },
    });
    await harness.generate("timestamps");

    assert.equal(harness.messages.length, 1);
    assert.equal(harness.messages[0].kind, "selectedProviderTimestamps");
    assert.equal(harness.messages[0].transcriptMetadata.durationSeconds, 1154);
});

test("Chapters uses the main video duration when it is already loaded", async () => {
    const harness = chapterGenerationHarness({
        player: { duration: 1154.7, videoID: "test-video" },
    });
    await harness.generate("timestamps");

    assert.equal(harness.messages[0].transcriptMetadata.durationSeconds, 1154);
});

test("Chapters skips a stale duration and starts generation immediately", async () => {
    const harness = chapterGenerationHarness({
        player: { duration: 200, videoID: "previous-video" },
        initialResponse: { videoDetails: { videoId: "previous-video", lengthSeconds: "200" } },
    });
    await harness.generate("timestamps");

    assert.equal(harness.messages.length, 1);
    assert.equal(harness.messages[0].kind, "selectedProviderTimestamps");
    assert.equal(harness.messages[0].transcriptMetadata.durationSeconds, 0);
});

test("Chapters starts immediately when only an ad duration is available", async () => {
    const harness = chapterGenerationHarness({
        player: { ad: true, duration: 15, videoID: "test-video" },
    });
    await harness.generate("timestamps");

    assert.equal(harness.messages.length, 1);
    assert.equal(harness.messages[0].transcriptMetadata.durationSeconds, 0);
});

test("an in-flight result stays with its original model after Settings changes", async () => {
    const harness = chapterGenerationHarness({
        onPoll: (state) => {
            state.settings.summaryModelID = "gemini-4-neon";
            return { ok: true, text: "Helium result", engineLabel: "Gemini Helium" };
        },
    });
    await harness.generate("summary");
    assert.equal(harness.messages[0].expectedSettings.modelID, "gemini-helium");
    const key = "youtube-timestamps-generation:test-video:summary:googleGemini:gemini-helium:selectedModel";
    assert.equal(harness.savedResults.get(key)?.text, "Helium result");
    assert.equal(harness.savedResults.size, 1);
    assert.equal(harness.state.summaryText, undefined);
});

test("local Summary keeps timestamped cues and requests the local engine", async () => {
    const harness = chapterGenerationHarness();
    harness.state.settings.summaryEngine = "appleIntelligence";
    harness.state.settings.summaryModelID = "appleIntelligence";
    await harness.generate("summary");
    assert.equal(harness.messages[0].transcript, "[00:00] Intro");
    assert.equal(harness.messages[0].expectedSettings.summaryEngine, "appleIntelligence");
});

test("provider failures allow fallback while invalid chapter rows stay visible as an error", async () => {
    for (const invalidChapters of [true, false]) {
        const error = invalidChapters ? "Invalid timestamp" : "Provider unavailable";
        const harness = chapterGenerationHarness({
            onPoll: () => ({ ok: false, error, debug: { native: { invalidChapters } } }),
        });
        await harness.generate("timestamps");
        assert.equal(harness.state.errors.timestamps, error);
        assert.deepEqual(harness.fallbacks, invalidChapters ? [] : [["test-video", "timestamps"]]);
    }
});

test("a retry polls the same job after a timeout and starts a fresh job after a confirmed failure", async () => {
    const responses = [
        { ok: false, error: "Poll timed out", jobUnconfirmed: true },
        { ok: false, error: "Provider failed" },
        { stale: true },
    ];
    const harness = chapterGenerationHarness({ onPoll: () => responses.shift() });
    await harness.generate("timestamps");
    assert.equal(harness.state.errors.timestamps, "Poll timed out");
    assert.deepEqual(harness.fallbacks, []);
    assert.equal(harness.messages.length, 1);

    harness.advanceClock(7 * 60 * 1000);
    await harness.generate("timestamps");
    assert.deepEqual(harness.polledJobs, ["test-job", "test-job"]);
    assert.equal(harness.messages.length, 1);
    assert.equal(harness.state.errors.timestamps, "Provider failed");

    await harness.generate("timestamps");
    assert.equal(harness.messages.length, 2);
});

test("native chapters never suppress an unattempted automatic summary", () => {
    assert.deepEqual(automaticGenerationKinds({
        canGenerateTimestamps: true,
        canGenerateSummary: true,
        timestampsText: "0:00 Native chapter",
        summaryText: "",
        attempted: {
            timestamps: true,
            summary: false,
        },
    }), ["summary"]);

    assert.deepEqual(automaticGenerationKinds({
        canGenerateTimestamps: true,
        canGenerateSummary: true,
        timestampsText: "",
        summaryText: "",
        timestampsBlocked: true,
        attempted: {
            timestamps: false,
            summary: false,
        },
    }), ["summary"]);
});

test("on-demand mode skips automatic Summary and keeps the manual action available", async () => {
    const source = fs.readFileSync(path.resolve(__dirname, resources, "content.js"), "utf8");
    const requests = [];
    const state = { statusKnown: true, settings: { generateSummariesAutomatically: false }, autogenerationAttempted: {} };
    const context = vm.createContext({
        state,
        document: { hidden: false },
        isWatchPage: () => true,
        watchVideoKey: () => "test-video",
        chapterGenerationSurfaceAvailable: () => true,
        applyPreferredChapters() {},
        prefetchSharedChapters() {},
        prefetchTranscript() {},
        canGenerateTimestamps: () => true,
        canGenerateSummary: () => true,
        chapterSourceDecision: () => "generated",
        automaticGenerationKinds,
        requestGeneration: async (kind) => { requests.push(kind); },
    });
    vm.runInContext(source.slice(
        source.indexOf("async function maybeGenerateSummary()"),
        source.indexOf("function autogenerateAnalysisInBackground()"),
    ), context);

    await context.maybeAutogenerateAnalysis();
    assert.deepEqual(requests, ["timestamps"]);
    assert.equal(state.autogenerationAttempted.summary, undefined);

    await context.maybeGenerateSummary();
    assert.deepEqual(requests, ["timestamps", "summary"]);

    state.settings.generateSummariesAutomatically = true;
    state.statusChecking = true;
    await context.maybeAutogenerateAnalysis();
    assert.equal(requests.length, 2);

    state.statusChecking = false;
    await context.maybeAutogenerateAnalysis();
    assert.deepEqual(requests, ["timestamps", "summary", "summary"]);
});

test("generation identity cannot collide across video resets", () => {
    const invalidated = invalidateGenerationIDs({ timestamps: 1, summary: 4 });
    assert.deepEqual(invalidated, { timestamps: 2, summary: 5 });

    assert.equal(generationRequestIsCurrent({
        currentVideoKey: "video-b",
        requestVideoKey: "video-a",
        currentGenerationID: 1,
        requestGenerationID: 1,
    }), false);
    assert.equal(generationRequestIsCurrent({
        currentVideoKey: "video-a",
        requestVideoKey: "video-a",
        currentGenerationID: invalidated.timestamps,
        requestGenerationID: 1,
    }), false);
    assert.equal(generationRequestIsCurrent({
        currentVideoKey: "video-a",
        requestVideoKey: "video-a",
        currentGenerationID: 2,
        requestGenerationID: 2,
    }), true);
});

test("generation request preparation is deterministic", () => {
    const sharedTranscript = "[00:01] Hello\n[01:02:03] World";

    assert.equal(generationKindForTab("timestamps", true), "selectedProviderTimestamps");
    assert.equal(generationKindForTab("summary", true), "selectedProviderSummary");
    assert.equal(generationKindForTab("summary", false), "summaryFull");
    assert.equal(transcriptForGeneration("summary", sharedTranscript, true), "Hello\nWorld");
    assert.equal(transcriptForGeneration("summary", sharedTranscript, false), sharedTranscript);
    assert.equal(transcriptForGeneration("timestamps", sharedTranscript), sharedTranscript);
    assert.equal(generationTimeoutForTranscript("x".repeat(30000)), 6 * 60 * 1000);
    assert.equal(generationTimeoutForTranscript("x".repeat(40001)), 7.5 * 60 * 1000);
});

test("generation request deduplication always releases its key", async () => {
    let release;
    const pending = new Promise((resolve) => { release = resolve; });
    const deduplicator = createRequestDeduplicator();
    const first = deduplicator.run("video:summary", () => pending);
    const duplicate = await deduplicator.run("video:summary", () => assert.fail("duplicate task ran"));

    assert.equal(duplicate.started, false);
    assert.equal(deduplicator.isActive("video:summary"), true);
    release("done");
    assert.deepEqual(await first, { started: true, value: "done" });
    assert.equal(deduplicator.isActive("video:summary"), false);
});

test("background generation polling reports progress and normalizes completion", async () => {
    let clock = 0;
    const responses = [
        { ok: true, status: "running", debug: { messages: "started" } },
        { ok: true, status: "running", debug: { messages: "working" } },
        { ok: true, status: "completed", text: "result", engineLabel: "Grok 4.5", debug: {} },
    ];
    const messages = [];
    const waits = [];
    const poller = createJobPoller({
        request: async () => responses.shift(),
        now: () => clock,
        sleep: async (milliseconds) => { clock += milliseconds; },
        pollIntervalMs: 1000,
        waitNoticeIntervalMs: 1000,
    });

    const response = await poller.poll({
        jobID: "job-1",
        timeoutMs: 10000,
        onMessages: (message) => messages.push(message),
        onWait: (seconds) => waits.push(seconds),
    });

    assert.equal(response.ok, true);
    assert.equal(response.text, "result");
    assert.equal(response.engineLabel, "Grok 4.5");
    assert.deepEqual(messages, ["started", "working"]);
    assert.deepEqual(waits, [1]);
});

test("background polling discards a response after video state becomes stale", async () => {
    const poller = createJobPoller({
        request: async () => ({ ok: true, status: "completed", text: "old video" }),
    });

    assert.deepEqual(await poller.poll({
        jobID: "job-old",
        timeoutMs: 1000,
        isCurrent: () => false,
    }), { stale: true });
});

test("background polling survives a timed-out status poll and still returns the completed job", async () => {
    let clock = 0;
    const steps = [
        () => { throw new Error("Timed out after 20 seconds."); },
        () => ({ ok: true, status: "running", debug: {} }),
        () => ({ ok: true, status: "completed", text: "sol result", debug: {} }),
    ];
    const transient = [];
    const poller = createJobPoller({
        request: async () => steps.shift()(),
        now: () => clock,
        sleep: async (milliseconds) => { clock += milliseconds; },
        pollIntervalMs: 1000,
    });

    const response = await poller.poll({
        jobID: "job-sol",
        timeoutMs: 450000,
        onTransientError: (error, attempt) => transient.push([error.message, attempt]),
    });

    assert.equal(response.ok, true);
    assert.equal(response.text, "sol result");
    assert.deepEqual(transient, [["Timed out after 20 seconds.", 1]]);
});

test("background polling gives up after repeated unanswered status polls", async () => {
    let clock = 0;
    const poller = createJobPoller({
        request: async () => { throw new Error("Timed out after 20 seconds."); },
        now: () => clock,
        sleep: async (milliseconds) => { clock += milliseconds; },
        maxConsecutiveTransientFailures: 2,
    });

    const response = await poller.poll({ jobID: "job-dead", timeoutMs: 450000 });

    assert.equal(response.ok, false);
    assert.equal(response.jobUnconfirmed, true);
    assert.equal(response.error, "Timed out after 20 seconds.");
    assert.equal(response.debug.layer, "content");
});
