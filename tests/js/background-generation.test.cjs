const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

// Exercise the real background job lifecycle as well as its diagnostic helpers.
const backgroundPath = path.resolve(
    __dirname,
    "../../YouTube Timestamps and Summaries Extension/Resources/background.js",
);

function loadBackgroundSandbox(sendNativeMessage = async () => ({})) {
    const sandbox = {
        browser: {
            runtime: {
                onMessage: {
                    addListener(handler) { sandbox.onMessageHandler = handler; },
                },
                sendNativeMessage,
            },
        },
        console: {
            debug() {},
        },
        setTimeout,
        clearTimeout,
    };

    vm.createContext(sandbox);
    vm.runInContext(fs.readFileSync(backgroundPath, "utf8"), sandbox);
    return sandbox;
}

async function waitForBackgroundJob(sandbox, jobID) {
    for (let attempt = 0; attempt < 20; attempt += 1) {
        await new Promise((resolve) => setImmediate(resolve));
        const response = sandbox.getGenerateJob(jobID);
        if (response.status !== "running") {
            return response;
        }
    }
    assert.fail(`Background job ${jobID} did not finish`);
}

test("Apple summary redaction has one native source of truth", () => {
    const backgroundSource = fs.readFileSync(backgroundPath, "utf8");

    assert.doesNotMatch(backgroundSource, /APPLE_SUMMARY_REDACTION_PATTERNS/);
    assert.doesNotMatch(backgroundSource, /function redactAppleSummaryTranscript/);
    assert.match(backgroundSource, /nativeTranscriptRedactions/);
});

test("shared chapter requests forward only a valid video ID to the native reader", async () => {
    const sent = [];
    const sandbox = loadBackgroundSandbox(async (app, message) => {
        sent.push({ app, message });
        return { ok: true, found: false };
    });
    await sandbox.onMessageHandler({ type: "ai:getSharedChapters", videoId: "9mFfyMWGKiw", transcript: "private", apiKey: "private" });
    assert.equal(sent.length, 1);
    assert.deepEqual(JSON.parse(JSON.stringify(sent[0].message)), { action: "getSharedChapters", videoId: "9mFfyMWGKiw" });
    const invalid = await sandbox.onMessageHandler({ type: "ai:getSharedChapters", videoId: "../secret" });
    assert.equal(invalid.ok, false);
    assert.equal(sent.length, 1);
});

test("the chapter preference can be read independently of provider status", async () => {
    const sent = [];
    const sandbox = loadBackgroundSandbox(async (_app, message) => {
        sent.push(message.action);
        return { ok: true, chapterPreference: "preferChannel" };
    });
    const result = await sandbox.onMessageHandler({ type: "ai:getChapterPreference" });
    assert.equal(result.chapterPreference, "preferChannel");
    assert.deepEqual(sent, ["getChapterPreference"]);
});

test("native generation diagnostics expose xAI latency and token usage", () => {
    const { appendNativeGenerationDiagnostics } = loadBackgroundSandbox();
    const job = { messages: [] };

    appendNativeGenerationDiagnostics(job, {
        reasoningEffort: "low",
        timeToFirstOutputMs: 12_345,
        inputTokens: 40_030,
        cachedInputTokens: 0,
        outputTokens: 420,
        reasoningTokens: 120,
        totalTokens: 40_450,
        serviceTier: "default",
    });

    const messages = job.messages.join("\n");
    assert.match(messages, /reasoning effort: low/);
    assert.match(messages, /time to first output: 12\.3s/);
    assert.match(messages, /tokens: 40030 input \(0 cached\), 420 output \(120 reasoning\), 40450 total/);
    assert.match(messages, /service tier: default/);
});

test("successful native generation jobs reach completion for every production route", async () => {
    const cases = [
        {
            name: "ChatGPT Chapters",
            kind: "selectedProviderTimestamps",
            settings: {
                providerID: "openaiCodex",
                modelID: "gpt-6.2-sol",
                modelLabel: "GPT-6.2 Sol",
            },
            expectedAction: "generateCodexTimestamps",
            debug: {},
        },
        {
            name: "ChatGPT Summary",
            kind: "selectedProviderSummary",
            settings: {
                providerID: "openaiCodex",
                modelID: "gpt-6.2-sol",
                modelLabel: "GPT-6.2 Sol",
                summaryModelID: "gpt-6.2-sol",
                summaryModelLabel: "GPT-6.2 Sol",
                summaryEngine: "selectedModel",
            },
            expectedAction: "generateCodexSummary",
            debug: {},
        },
        {
            name: "Grok Chapters",
            kind: "selectedProviderTimestamps",
            settings: {
                providerID: "xaiOAuth",
                modelID: "grok-4.5",
                modelLabel: "Grok 4.5",
            },
            expectedAction: "generateGrokTimestamps",
            debug: {
                reasoningEffort: "low",
                inputTokens: 1_000,
                outputTokens: 100,
            },
        },
        {
            name: "Grok Summary",
            kind: "selectedProviderSummary",
            settings: {
                providerID: "xaiOAuth",
                modelID: "grok-4.5",
                modelLabel: "Grok 4.5",
                summaryModelID: "grok-4.5",
                summaryModelLabel: "Grok 4.5",
                summaryEngine: "selectedModel",
            },
            expectedAction: "generateGrokSummary",
            debug: {
                reasoningEffort: "low",
                inputTokens: 2_000,
                outputTokens: 200,
            },
        },
        {
            name: "Gemini Chapters",
            kind: "selectedProviderTimestamps",
            settings: { providerID: "googleGemini", modelID: "gemini-flash-latest", modelLabel: "Gemini Flash (latest)" },
            expectedAction: "generateGeminiTimestamps",
            engineLabel: "Gemini 3.8 Flash",
            debug: { reasoningEffort: "low", inputTokens: 100, outputTokens: 20, reasoningTokens: 10 },
        },
        {
            name: "Gemini Summary",
            kind: "selectedProviderSummary",
            settings: {
                providerID: "googleGemini", modelID: "gemini-flash-latest", modelLabel: "Gemini Flash (latest)",
                summaryModelID: "gemini-flash-latest", summaryModelLabel: "Gemini Flash (latest)", summaryEngine: "selectedModel",
            },
            expectedAction: "generateGeminiSummary",
            engineLabel: "Gemini 3.8 Flash",
            debug: { reasoningEffort: "low", inputTokens: 200, outputTokens: 50 },
        },
        {
            name: "Gemini with Apple Summary",
            kind: "selectedProviderSummary",
            settings: {
                providerID: "googleGemini", modelID: "gemini-flash-latest", modelLabel: "Gemini Flash (latest)",
                summaryModelID: "appleIntelligence", summaryEngine: "appleIntelligence",
            },
            expectedAction: "generateContent",
            debug: {},
        },
        {
            name: "Apple Summary",
            kind: "selectedProviderSummary",
            settings: {
                providerID: "xaiOAuth",
                modelID: "grok-4.5",
                modelLabel: "Grok 4.5",
                summaryModelID: "appleIntelligence",
                summaryModelLabel: "Apple Intelligence",
                summaryEngine: "appleIntelligence",
            },
            expectedAction: "generateContent",
            debug: {
                nativeTranscriptRedactions: 2,
                summaryStrategy: "adaptiveGrounded",
            },
        },
    ];

    for (const testCase of cases) {
        const actions = [];
        const sandbox = loadBackgroundSandbox(async (_appID, message) => {
            actions.push(message.action);
            if (message.action === "getGenerationSettings") {
                return { ok: true, settings: testCase.settings };
            }
            return {
                ok: true,
                text: `${testCase.name} result`,
                engineLabel: testCase.engineLabel,
                debug: testCase.debug,
            };
        });

        const started = sandbox.startGenerateJob(
            testCase.kind,
            "A complete transcript",
            { languageCode: "en", languageLabel: "English" }
        );
        const completed = await waitForBackgroundJob(sandbox, started.jobId);

        assert.equal(completed.status, "completed", testCase.name);
        assert.equal(completed.error, "", testCase.name);
        assert.equal(completed.text, `${testCase.name} result`, testCase.name);
        if (testCase.engineLabel) {
            assert.equal(completed.engineLabel, testCase.engineLabel, testCase.name);
            assert.equal(completed.debug.engineLabel, testCase.engineLabel, testCase.name);
        }
        assert.deepEqual(actions, ["getGenerationSettings", testCase.expectedAction]);
        assert.doesNotMatch(completed.debug.messages, /background exception/);
    }
});

test("chapter jobs forward actual duration to every provider without forwarding extra video context", async () => {
    for (const [providerID, action] of [["openaiCodex", "generateCodexTimestamps"], ["xaiOAuth", "generateGrokTimestamps"], ["googleGemini", "generateGeminiTimestamps"]]) {
        const sent = [];
        const sandbox = loadBackgroundSandbox(async (_app, message) => {
            sent.push(message);
            if (message.action === "getGenerationSettings") return { ok: true, settings: { providerID, modelID: "test-model" } };
            return { ok: true, text: "00:00 Intro\n02:31 Topic" };
        });
        const started = sandbox.startGenerateJob("selectedProviderTimestamps", "[00:00] Intro", {
            durationSeconds: 300, videoTitle: "Local title", videoDescription: "Local description",
        });
        const result = await waitForBackgroundJob(sandbox, started.jobId);
        assert.equal(result.status, "completed");
        assert.equal(sent[1].action, action);
        assert.equal(sent[1].durationSeconds, 300);
        assert.equal(sent[1].videoTitle, undefined);
        assert.equal(sent[1].videoDescription, undefined);
        assert.equal(result.text, "00:00 Intro\n02:31 Topic");
    }
});

test("a repeated generation start in the same tab reuses the active native call", async () => {
    const selection = { providerID: "googleGemini", modelID: "gemini-helium", summaryEngine: "selectedModel" };
    const providerCalls = [];
    const sandbox = loadBackgroundSandbox(async (_app, message) => {
        if (message.action === "getGenerationSettings") {
            return { ok: true, settings: { ...selection, summaryModelID: selection.modelID } };
        }
        return new Promise((resolve) => providerCalls.push(resolve));
    });
    const message = {
        type: "ai:startGenerate", kind: "selectedProviderSummary", expectedSettings: selection,
        generationKey: "video:summary:gemini-helium", transcript: "Transcript",
    };
    const start = (id) => sandbox.onMessageHandler(message, { tab: { id } });
    try {
        const first = await start(10);
        const retry = await start(10);
        assert.equal(retry.jobId, first.jobId);
        assert.equal(providerCalls.length, 1);

        const otherTab = await start(11);
        assert.notEqual(otherTab.jobId, first.jobId);
        await new Promise(setImmediate);
        assert.equal(providerCalls.length, 2);

        providerCalls[0]({ ok: true, text: "Completed summary" });
        assert.equal((await waitForBackgroundJob(sandbox, retry.jobId)).text, "Completed summary");
    } finally {
        for (const resolve of providerCalls) resolve({ ok: true, text: "Summary" });
    }
});

test("generation stops before dispatch after lookup failure or a change to the requested engine", async () => {
    const selection = { providerID: "googleGemini", modelID: "appleIntelligence", summaryEngine: "appleIntelligence" };
    const cases = [
        [{ ok: false }, /read generation settings/],
        [{ ok: true, settings: { providerID: "googleGemini", summaryModelID: "gemini-4-neon", summaryEngine: "selectedModel" } }, /settings changed/],
        [{ ok: true, summaryAvailable: false, settings: { providerID: "googleGemini", summaryModelID: "appleIntelligence", summaryEngine: "appleIntelligence" } }, /Apple Intelligence is not available/],
    ];
    for (const [status, error] of cases) {
        const actions = [];
        const sandbox = loadBackgroundSandbox(async (_appID, message) => {
            actions.push(message.action);
            return status;
        });
        const started = await sandbox.onMessageHandler({
            type: "ai:startGenerate", kind: "selectedProviderSummary", expectedSettings: selection,
            transcript: "[00:00] Local summary fixture",
        });
        const result = await waitForBackgroundJob(sandbox, started.jobId);
        assert.equal(result.status, "failed");
        assert.match(result.error, error);
        assert.deepEqual(actions, ["getGenerationSettings"]);
    }
});

test("transcript input combines length and language in one log line", () => {
    const { transcriptInputMessage } = loadBackgroundSandbox();

    assert.equal(
        transcriptInputMessage("x".repeat(61_222), {
            languageCode: "en",
            languageLabel: "English",
        }),
        "input: 61222 chars, English (en)"
    );
    assert.equal(
        transcriptInputMessage("hello", {}),
        "input: 5 chars"
    );
    assert.equal(
        transcriptInputMessage("", {
            languageCode: "en",
            languageLabel: "English",
        }),
        "input: unavailable"
    );
});

test("selected-provider summaries forward video context without changing timestamp requests", async () => {
    const messages = [];
    const sandbox = loadBackgroundSandbox(async (_appID, message) => {
        messages.push(message);
        if (message.action === "getGenerationSettings") {
            return {
                ok: true,
                settings: {
                    providerID: "openaiCodex",
                    modelID: "gpt-6.2-sol",
                    summaryModelID: "gpt-6.2-sol",
                    summaryEngine: "selectedModel",
                },
            };
        }
        return { ok: true, text: "Summary", debug: {} };
    });

    const started = sandbox.startGenerateJob(
        "selectedProviderSummary",
        "A complete transcript",
        {
            languageCode: "en",
            languageLabel: "English",
            trackKind: "asr",
            videoTitle: "A Test Video",
            channelName: "Example Channel",
            videoDescription: "Useful context.",
            durationSeconds: 3723,
        }
    );
    await waitForBackgroundJob(sandbox, started.jobId);

    assert.equal(messages[1].action, "generateCodexSummary");
    assert.equal(messages[1].videoTitle, "A Test Video");
    assert.equal(messages[1].channelName, "Example Channel");
    assert.equal(messages[1].videoDescription, "Useful context.");
    assert.equal(messages[1].durationSeconds, 3723);
    assert.equal(messages[1].captionKind, "asr");
});
