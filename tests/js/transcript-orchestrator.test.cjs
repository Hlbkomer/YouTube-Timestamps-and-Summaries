const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const {
    createTranscriptOrchestrator,
    isTranscriptOpenControlLabel,
    transcriptOpenControl,
} = require("../../YouTube Timestamps and Summaries Extension/Resources/transcript-orchestrator.js");

const contentSource = fs.readFileSync(path.resolve(
    __dirname,
    "../../YouTube Timestamps and Summaries Extension/Resources/content.js",
), "utf8");

test("transcript controls require explicit transcript semantics", () => {
    assert.equal(isTranscriptOpenControlLabel("Show transcript"), true);
    assert.equal(isTranscriptOpenControlLabel("Zobraziť prepis"), true);
    assert.equal(isTranscriptOpenControlLabel("More"), false);
    assert.equal(isTranscriptOpenControlLabel("Description"), false);
    assert.equal(isTranscriptOpenControlLabel(""), false);
});

test("transcript discovery requires a real transcript control", () => {
    const visibleTranscript = {
        textContent: "Show transcript",
        getAttribute: () => null,
    };
    const collapsedTranscript = {
        textContent: "Zobraziť prepis",
        getAttribute: () => null,
    };
    const disabledTranscript = {
        disabled: true,
        textContent: "Show transcript",
        getAttribute: () => null,
    };
    const genericSectionControl = {
        textContent: "More",
        getAttribute: () => null,
    };

    assert.equal(transcriptOpenControl([], []), null);
    assert.equal(transcriptOpenControl([], [genericSectionControl]), null);
    assert.equal(
        transcriptOpenControl([visibleTranscript], [collapsedTranscript]),
        visibleTranscript
    );
    assert.equal(
        transcriptOpenControl([], [disabledTranscript, collapsedTranscript]),
        collapsedTranscript
    );
});

test("fresh player caption URLs are tried before page-embedded caption URLs", () => {
    const resolverSource = contentSource.match(
        /async function resolveTranscript\([\s\S]+?\n}\n\nfunction needsTranscriptForTimestamps/,
    )?.[0] || "";
    const freshPlayerAttempt = resolverSource.indexOf(
        "fetchInnertubePlayerTracks(videoKey)",
    );
    const pageTrackAttempt = resolverSource.indexOf(
        "tryTranscriptTracks(videoKey, kind, source, tracks)",
    );

    assert.notEqual(freshPlayerAttempt, -1);
    assert.notEqual(pageTrackAttempt, -1);
    assert.ok(freshPlayerAttempt < pageTrackAttempt);
    assert.match(contentSource, /source: "page-embedded",\s+tracks: pageTracks/);
    assert.match(
        resolverSource,
        /tryTranscriptTracks\(videoKey, kind, "fresh YouTube player", playerTracks\)/,
    );
});

function deferred() {
    let resolve;
    let reject;
    const promise = new Promise((nextResolve, nextReject) => {
        resolve = nextResolve;
        reject = nextReject;
    });
    return { promise, reject, resolve };
}

function transcriptResolver(pageTracks, fetchResponse) {
    const requestPaths = [];
    const controllers = new Map();
    const stalled = deferred();
    const context = vm.createContext({
        URL,
        AbortSignal: { timeout(milliseconds) {
            assert.equal(milliseconds, 5000);
            const controller = new AbortController();
            controllers.set(controller.signal, controller);
            return controller.signal;
        } },
        fetch: async (url, options) => {
            const pathname = new URL(url).pathname;
            requestPaths.push(pathname);
            assert.equal(options.credentials, "include");
            assert.ok(controllers.has(options.signal));
            return fetchResponse(pathname, () => new Promise((_, reject) => {
                options.signal.addEventListener("abort", () => reject(options.signal.reason), { once: true });
                stalled.resolve(options.signal);
            }));
        },
        getYTCfg: () => ({ INNERTUBE_API_KEY: "test-key" }),
        getPageCaptionTracks: () => pageTracks,
        innertubePlayerTrackCache: new Map(),
        timedTextTrackCache: new Map(),
        captionTracksFromPlayerResponse: (response) => response.tracks,
        uniqueCaptionTracks: (tracks) => tracks,
        rankCaptionTracks: (tracks) => tracks,
        trackLabel: (track) => track.languageCode,
        trackLanguageLabel: () => "English",
        parseTranscriptBody: (body) => JSON.parse(body),
        describeTranscriptBody: (body) => body,
        formatTranscriptTime: () => "00:00",
        sleep: () => assert.fail("A timed-out request should advance directly to the next source"),
        logTranscriptDebug() {},
        rememberTranscript() {},
    });
    const block = (start, end) => contentSource.slice(contentSource.indexOf(start), contentSource.indexOf(end));
    vm.runInContext([
        block("const TRANSCRIPT_TRACK_WAIT_ATTEMPTS =", "const NAVIGATION_URL_CHECK_INTERVAL_MS ="),
        block("function fetchCaptionResponse(", "function trackLabel("),
        block("function transcriptURLCandidates(", "function uniqueElements("),
        block("async function tryTranscriptTracks(", "function needsTranscriptForTimestamps("),
    ].join("\n"), context);
    return {
        resolve: () => context.resolveTranscript("test-video", "timestamps"),
        expireStalledRequest: async () => {
            const signal = await stalled.promise;
            controllers.get(signal).abort(new DOMException("The operation timed out.", "TimeoutError"));
        },
        requestPaths,
    };
}

const freshTrack = { baseUrl: "https://www.youtube.com/captions/fresh", languageCode: "en" };
const pageTrack = { baseUrl: "https://www.youtube.com/captions/page", languageCode: "en" };

test("a stalled timed-text lookup advances to player captions without retrying the same lookup", async () => {
    const resolver = transcriptResolver([], (pathname, stall) => {
        if (pathname === "/api/timedtext") return stall();
        if (pathname === "/youtubei/v1/player") return Response.json({ tracks: [freshTrack] });
        assert.equal(pathname, "/captions/fresh");
        return Response.json([{ startSeconds: 0, text: "Player captions" }]);
    });

    const transcript = resolver.resolve();
    await resolver.expireStalledRequest();
    assert.equal((await transcript).text, "[00:00] Player captions");
    assert.deepEqual(resolver.requestPaths, ["/api/timedtext", "/youtubei/v1/player", "/captions/fresh"]);
});

test("a stall while reading caption text advances to page-embedded captions", async () => {
    const resolver = transcriptResolver([pageTrack], (pathname, stall) => {
        if (pathname === "/youtubei/v1/player") return Response.json({ tracks: [freshTrack] });
        if (pathname === "/captions/fresh") return { ok: true, text: stall };
        assert.equal(pathname, "/captions/page");
        return Response.json([{ startSeconds: 0, text: "Page captions" }]);
    });

    const transcript = resolver.resolve();
    await resolver.expireStalledRequest();
    assert.equal((await transcript).text, "[00:00] Page captions");
    assert.deepEqual(resolver.requestPaths, ["/youtubei/v1/player", "/captions/fresh", "/captions/page"]);
});

test("completed transcripts bypass discovery and report a cache hit", async () => {
    const transcript = { text: "hello", lineCount: 1 };
    const cacheHits = [];
    const orchestrator = createTranscriptOrchestrator({
        completedCache: new Map([["video", transcript]]),
        requestCache: new Map(),
        resolveTranscript: async () => assert.fail("cached transcript should not resolve again"),
        onCacheHit: (kind, value) => cacheHits.push([kind, value]),
    });

    assert.equal(await orchestrator.get("video", "summary"), transcript);
    assert.equal(orchestrator.status("video"), "available");
    assert.equal(orchestrator.hasAvailableTranscript("video"), true);
    assert.deepEqual(cacheHits, [["summary", transcript]]);
});

test("simultaneous transcript consumers share one in-flight request", async () => {
    const pending = deferred();
    let resolveCount = 0;
    const requestCache = new Map();
    const orchestrator = createTranscriptOrchestrator({
        completedCache: new Map(),
        requestCache,
        resolveTranscript: () => {
            resolveCount += 1;
            return pending.promise;
        },
    });

    const first = orchestrator.get("video", "summary");
    const second = orchestrator.get("video", "timestamps");
    assert.equal(resolveCount, 1);
    assert.equal(orchestrator.status("video"), "pending");

    const transcript = { text: "shared", lineCount: 1 };
    pending.resolve(transcript);
    assert.equal(await first, transcript);
    assert.equal(await second, transcript);
    assert.equal(orchestrator.status("video"), "available");
    assert.equal(requestCache.size, 0);
});

test("manual generated chapters reuse the transcript already fetched for Summary", async () => {
    const transcript = {
        text: "[00:01] Shared transcript",
        lineCount: 1,
    };
    const completedCache = new Map();
    let resolveCount = 0;
    const orchestrator = createTranscriptOrchestrator({
        completedCache,
        requestCache: new Map(),
        resolveTranscript: async (videoKey) => {
            resolveCount += 1;
            // Production transcript discovery stores the selected caption
            // track before returning it to the first generation consumer.
            completedCache.set(videoKey, transcript);
            return transcript;
        },
    });

    const summaryTranscript = await orchestrator.get("video", "summary");
    const chapterTranscript = await orchestrator.get("video", "timestamps");

    assert.equal(summaryTranscript, transcript);
    assert.equal(chapterTranscript, transcript);
    assert.equal(resolveCount, 1);
});

test("repeated consumers report one shared-wait diagnostic per kind", async () => {
    const pending = deferred();
    const sharedKinds = [];
    const orchestrator = createTranscriptOrchestrator({
        completedCache: new Map(),
        requestCache: new Map(),
        resolveTranscript: () => pending.promise,
        onSharedRequest: (kind) => sharedKinds.push(kind),
    });

    const first = orchestrator.get("video", "summary", { allowNativePanelOpen: false });
    const joinedSummaryA = orchestrator.get("video", "summary", { allowNativePanelOpen: false });
    const joinedSummaryB = orchestrator.get("video", "summary", { allowNativePanelOpen: false });
    const joinedTimestamps = orchestrator.get("video", "timestamps", { allowNativePanelOpen: false });
    assert.deepEqual(sharedKinds, ["summary", "timestamps"]);

    const transcript = { text: "shared", lineCount: 1 };
    pending.resolve(transcript);
    assert.deepEqual(await Promise.all([
        first,
        joinedSummaryA,
        joinedSummaryB,
        joinedTimestamps,
    ]), [transcript, transcript, transcript, transcript]);
});

test("an active request can retry after a shared passive fetch fails", async () => {
    const passive = deferred();
    const passiveFailures = [];
    let resolveCount = 0;
    const orchestrator = createTranscriptOrchestrator({
        completedCache: new Map(),
        requestCache: new Map(),
        resolveTranscript: (_videoKey, _kind, options) => {
            resolveCount += 1;
            if (!options.allowNativePanelOpen) {
                return passive.promise;
            }
            return Promise.resolve({ text: "native panel", lineCount: 1 });
        },
        onPassiveFailure: (_kind, error) => passiveFailures.push(error.message),
    });

    const first = orchestrator.get("video", "summary", { allowNativePanelOpen: false });
    const second = orchestrator.get("video", "transcript", { allowNativePanelOpen: true });
    assert.equal(orchestrator.status("video"), "pending");
    passive.reject(new Error("passive unavailable"));

    await assert.rejects(first, /passive unavailable/);
    assert.deepEqual(await second, { text: "native panel", lineCount: 1 });
    assert.equal(orchestrator.status("video"), "available");
    assert.equal(resolveCount, 2);
    assert.deepEqual(passiveFailures, ["passive unavailable"]);
});

test("a completed transcript miss is terminal for fallback placement until retried", async () => {
    let transcript = null;
    const orchestrator = createTranscriptOrchestrator({
        completedCache: new Map(),
        requestCache: new Map(),
        resolveTranscript: async () => transcript,
    });

    assert.equal(orchestrator.status("video"), "unknown");
    assert.equal(orchestrator.hasAvailableTranscript("video"), false);
    assert.equal(await orchestrator.get("video", ""), null);
    assert.equal(orchestrator.status("video"), "unavailable");
    assert.equal(orchestrator.hasAvailableTranscript("video"), false);

    transcript = { text: "captions appeared", lineCount: 1 };
    assert.deepEqual(await orchestrator.get("video", "summary"), transcript);
    assert.equal(orchestrator.status("video"), "available");
    assert.equal(orchestrator.hasAvailableTranscript("video"), true);

    orchestrator.forget("video");
    assert.equal(orchestrator.status("video"), "unknown");
});

test("passive transcript refresh stops after a miss and respects on-demand summaries", async () => {
    const transcriptCache = new Map();
    const transcriptRequestCache = new Map();
    const state = {
        settings: { generateSummariesAutomatically: false },
        timestampsSource: "youtubeChapters",
        timestampsText: "00:00 Intro",
        summaryText: "",
    };
    const videoKey = "test-video";
    const attempts = [];
    let panelRefreshes = 0;
    const transcriptOrchestrator = createTranscriptOrchestrator({
        completedCache: transcriptCache,
        requestCache: transcriptRequestCache,
        resolveTranscript: async (_videoKey, _kind, { allowNativePanelOpen }) => {
            attempts.push(allowNativePanelOpen);
            return allowNativePanelOpen ? { text: "Transcript found" } : null;
        },
    });
    const context = vm.createContext({
        state, transcriptOrchestrator, transcriptCache, transcriptRequestCache,
        currentVideoKey: videoKey,
        getVideoKey: () => videoKey,
        document: { hidden: false },
        canGenerateSummary: () => true,
        scheduleNativePanelRefresh: () => { panelRefreshes += 1; },
        syncNativeHeaderCopyButton() {},
    });
    vm.runInContext(contentSource.slice(
        contentSource.indexOf("function needsTranscriptForTimestamps("),
        contentSource.indexOf("function prefetchTranscriptForCopy("),
    ), context);

    assert.equal(context.prefetchTranscript(), null);
    state.settings.generateSummariesAutomatically = true;
    assert.equal(await context.prefetchTranscript(), null);
    assert.equal(context.prefetchTranscript(), null);
    assert.equal(panelRefreshes, 1);

    const transcript = await transcriptOrchestrator.get(videoKey, "summary");
    assert.equal(transcript.text, "Transcript found");
    assert.deepEqual(attempts, [false, true]);
});
