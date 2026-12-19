// Safari ignores this identifier and routes native messages to the containing app,
// but using the actual app bundle ID keeps the intent clear when reading the code.
const NATIVE_APP_ID = "Matuko.YouTube-Timestamps-and-Summaries";
const NATIVE_TIMEOUT_MS = 6 * 60 * 1000;
const JOB_RETENTION_MS = 30 * 60 * 1000;
const JOB_MESSAGE_LIMIT = 80;
const jobs = new Map();
let nextJobID = 0;

function debugLog(message, extra) {
    void extra;
    console.debug(`[Generation background] ${message}`);
}

async function withTimeout(promise, timeoutMs, timeoutMessage) {
    let timeoutID = null;

    try {
        return await Promise.race([
            promise,
            new Promise((_, reject) => {
                timeoutID = setTimeout(() => {
                    reject(new Error(timeoutMessage));
                }, timeoutMs);
            }),
        ]);
    } finally {
        if (timeoutID !== null) {
            clearTimeout(timeoutID);
        }
    }
}

function now() {
    return Date.now();
}

async function copyTextToClipboard(text) {
    const value = typeof text === "string" ? text : "";
    if (!value) {
        return { ok: false, error: "There is no text to copy." };
    }

    try {
        if (!globalThis.navigator?.clipboard?.writeText) {
            throw new Error("The extension clipboard API is unavailable.");
        }

        await globalThis.navigator.clipboard.writeText(value);
        return { ok: true };
    } catch (error) {
        debugLog("Extension clipboard write failed", error);
        return {
            ok: false,
            error: error?.message || "Safari denied clipboard access.",
        };
    }
}

async function sendNative(action, payload = {}, { waitForCompletion = false } = {}) {
    const startedAt = Date.now();
    debugLog(`Sending native message: ${action}`, payload);

    try {
        const request = browser.runtime.sendNativeMessage(NATIVE_APP_ID, {
            action,
            ...payload,
        });
        // Generation jobs keep tracking the native call after a sidebar poll times out.
        const response = waitForCompletion ? await request : await withTimeout(
            request, NATIVE_TIMEOUT_MS, `Timed out waiting for the native app after ${NATIVE_TIMEOUT_MS / 1000} seconds.`
        );

        if (!response || typeof response !== "object") {
            debugLog(`Native message returned no usable payload for ${action}`);
            return {
                ok: false,
                error: "The native app returned no data.",
                debug: {
                    layer: "background",
                    action,
                    durationMs: Date.now() - startedAt,
                },
            };
        }

        debugLog(`Native message completed: ${action} (${Date.now() - startedAt}ms)`, response);
        return response;
    } catch (error) {
        debugLog(`Native message failed: ${action} (${Date.now() - startedAt}ms)`, error);
        return {
            ok: false,
            error: error?.message || "The extension could not reach the native companion app.",
            debug: {
                layer: "background",
                action,
                durationMs: Date.now() - startedAt,
                detail: error?.stack || error?.message || String(error),
            },
        };
    }
}

function createJobID() {
    nextJobID += 1;
    return `job-${Date.now()}-${nextJobID}`;
}

function pruneJobs() {
    const now = Date.now();
    for (const [jobID, job] of jobs.entries()) {
        const referenceTime = job.finishedAt || job.startedAt;
        if (now - referenceTime > JOB_RETENTION_MS) {
            jobs.delete(jobID);
        }
    }
}

function appendJobMessage(job, message) {
    const line = `${new Date().toLocaleTimeString()} ${message}`;
    job.messages = [...(job.messages || []), line].slice(-JOB_MESSAGE_LIMIT);
}

function diagnosticInteger(value) {
    if (value === null || typeof value === "undefined" || value === "") {
        return null;
    }
    const number = Number(value);
    return Number.isFinite(number) ? Math.max(0, Math.round(number)) : null;
}

function appendNativeGenerationDiagnostics(job, debug = {}) {
    if (debug.model && debug.providerModel && debug.model !== debug.providerModel) {
        appendJobMessage(job, `model: ${debug.providerModel} (requested ${debug.model})`);
    }
    if (typeof debug.reasoningEffort === "string" && debug.reasoningEffort) {
        appendJobMessage(job, `reasoning effort: ${debug.reasoningEffort}`);
    }

    const timeToFirstOutputMs = Number(debug.timeToFirstOutputMs);
    if (Number.isFinite(timeToFirstOutputMs) && timeToFirstOutputMs >= 0) {
        const label = timeToFirstOutputMs >= 1000
            ? `${(timeToFirstOutputMs / 1000).toFixed(1)}s`
            : `${Math.round(timeToFirstOutputMs)}ms`;
        appendJobMessage(job, `time to first output: ${label}`);
    }

    const inputTokens = diagnosticInteger(debug.inputTokens);
    const cachedInputTokens = diagnosticInteger(debug.cachedInputTokens);
    const outputTokens = diagnosticInteger(debug.outputTokens);
    const reasoningTokens = diagnosticInteger(debug.reasoningTokens);
    const totalTokens = diagnosticInteger(debug.totalTokens);
    const tokenParts = [];
    if (inputTokens !== null) {
        tokenParts.push(`${inputTokens} input${cachedInputTokens !== null ? ` (${cachedInputTokens} cached)` : ""}`);
    }
    if (outputTokens !== null) {
        tokenParts.push(`${outputTokens} output${reasoningTokens !== null ? ` (${reasoningTokens} reasoning)` : ""}`);
    }
    if (totalTokens !== null) {
        tokenParts.push(`${totalTokens} total`);
    }
    if (tokenParts.length > 0) {
        appendJobMessage(job, `tokens: ${tokenParts.join(", ")}`);
    }

    if (typeof debug.serviceTier === "string" && debug.serviceTier) {
        appendJobMessage(job, `service tier: ${debug.serviceTier}`);
    }
}

function generationLabel(kind) {
    if (kind === "selectedProviderTimestamps") {
        return "timestamps";
    }

    if (kind === "selectedProviderSummary") {
        return "summary";
    }

    if (kind === "summaryFull") {
        return "summary";
    }

    return kind;
}

function transcriptInputMessage(transcriptText, metadata = {}) {
    if (!transcriptText) {
        return "input: unavailable";
    }

    const languageLabel = String(metadata.languageLabel || "").trim();
    const languageCode = String(metadata.languageCode || "").trim();
    const language = languageLabel && languageCode
        ? `${languageLabel} (${languageCode})`
        : (languageLabel || languageCode);
    const languageSuffix = language ? `, ${language}` : "";
    return `input: ${transcriptText.length} chars${languageSuffix}`;
}

function jobResponse(job) {
    return {
        ok: true,
        jobId: job.id,
        status: job.status,
        text: job.text || "",
        error: job.error || "",
        engineLabel: job.engineLabel || "",
        debug: {
            layer: "background",
            kind: job.kind,
            durationMs: Date.now() - job.startedAt,
            engineLabel: job.engineLabel || "",
            messages: (job.messages || []).join("\n"),
            native: job.nativeDebug || null,
        },
    };
}

async function statusPayload() {
    return await sendNative("getStatus");
}

function generationSettingsError(status, expected, kind) {
    const settings = status?.settings;
    const summary = kind === "selectedProviderSummary";
    const modelID = summary ? settings?.summaryModelID : settings?.modelID;
    if (status?.ok !== true || !["openaiCodex", "xaiOAuth", "googleGemini"].includes(settings?.providerID)
        || typeof modelID !== "string" || !modelID.trim()
        || (summary && !["appleIntelligence", "selectedModel"].includes(settings.summaryEngine))) {
        return "Couldn’t read generation settings. Try again.";
    }
    if (expected && (expected.providerID !== settings.providerID || expected.modelID !== modelID
        || (summary && expected.summaryEngine !== settings.summaryEngine))) {
        return "Generation settings changed. Select the tab again to retry.";
    }
    if (summary && status.summaryAvailable === false && settings.summaryEngine === "appleIntelligence") {
        return "Apple Intelligence is not available on this Mac.";
    }
    if (summary ? status.summaryAvailable === false : status.timestampsAvailable === false) {
        return "The selected provider is unavailable. Check the connection in Settings.";
    }
    return "";
}

function selectedProviderAction(providerID, kind) {
    if (providerID === "googleGemini") {
        return kind === "timestamps"
            ? "generateGeminiTimestamps"
            : "generateGeminiSummary";
    }
    if (providerID === "xaiOAuth") {
        return kind === "timestamps"
            ? "generateGrokTimestamps"
            : "generateGrokSummary";
    }

    return kind === "timestamps"
        ? "generateCodexTimestamps"
        : "generateCodexSummary";
}

async function generateSelectedProviderTimestamps(job, transcriptText, metadata, settings) {
    const { providerID, modelID } = settings;
    job.engineLabel = settings.modelLabel || modelID;
    const duration = Number(metadata.durationSeconds);

    return await sendNative(selectedProviderAction(providerID, "timestamps"), {
        transcript: transcriptText,
        model: modelID,
        languageCode: metadata.languageCode || "",
        languageLabel: metadata.languageLabel || "",
        durationSeconds: Number.isFinite(duration) && duration > 0 ? Math.floor(duration) : 0,
    }, { waitForCompletion: true });
}

async function generateConfiguredSummary(job, transcriptText, metadata, settings) {
    const { providerID, summaryModelID, summaryEngine } = settings;
    job.engineLabel = settings.summaryModelLabel || settings.summaryEngineLabel || summaryModelID;

    if (summaryEngine === "selectedModel") {
        return await sendNative(selectedProviderAction(providerID, "summary"), {
            transcript: transcriptText,
            model: summaryModelID,
            languageCode: metadata.languageCode || "",
            languageLabel: metadata.languageLabel || "",
            videoTitle: metadata.videoTitle || "",
            channelName: metadata.channelName || "",
            videoDescription: metadata.videoDescription || "",
            durationSeconds: diagnosticInteger(metadata.durationSeconds) || 0,
            captionKind: metadata.trackKind || "",
        }, { waitForCompletion: true });
    }

    return await sendNative("generateContent", {
        kind: "summaryFull",
        transcript: transcriptText,
        languageCode: metadata.languageCode || "",
        languageLabel: metadata.languageLabel || "",
    }, { waitForCompletion: true });
}

function startGenerateJob(kind, transcript = "", metadata = {}, expectedSettings, generationKey = "") {
    pruneJobs();
    if (generationKey) {
        for (const job of jobs.values()) {
            if (job.generationKey === generationKey && job.status === "running") {
                return jobResponse(job);
            }
        }
    }
    const transcriptText = typeof transcript === "string" ? transcript.trim() : "";
    const label = generationLabel(kind);

    const job = {
        id: createJobID(),
        kind,
        generationKey,
        status: "running",
        startedAt: Date.now(),
        finishedAt: 0,
        text: "",
        error: "",
        messages: [],
        nativeDebug: null,
        engineLabel: "",
    };
    appendJobMessage(job, transcriptInputMessage(transcriptText, metadata));
    jobs.set(job.id, job);

    void (async () => {
        let response;
        if (kind === "selectedProviderTimestamps" || kind === "selectedProviderSummary") {
            const status = await sendNative("getGenerationSettings");
            const error = generationSettingsError(status, expectedSettings, kind);
            if (error) {
                response = { ok: false, error };
            } else if (kind === "selectedProviderTimestamps") {
                response = await generateSelectedProviderTimestamps(job, transcriptText, metadata, status.settings);
            } else {
                response = await generateConfiguredSummary(job, transcriptText, metadata, status.settings);
            }
        } else {
            response = {
                ok: false,
                error: `Unsupported generation job: ${kind}`,
            };
        }
        job.nativeDebug = response?.debug || null;

        if (response?.ok) {
            job.status = "completed";
            job.text = response.text || "";
            job.engineLabel = response.engineLabel || job.engineLabel;
            if (response.debug?.betaModel) {
                appendJobMessage(job, `engine: ${response.debug.betaModel}`);
            }
            if (response.debug?.chunkStrategy) {
                appendJobMessage(job, `chunk strategy: ${response.debug.chunkStrategy}`);
            }
            if (response.debug?.summaryStrategy) {
                appendJobMessage(job, `summary strategy: ${response.debug.summaryStrategy}`);
            }
            if (response.debug?.summaryPath) {
                appendJobMessage(job, `summary path: ${response.debug.summaryPath}`);
            }
            if (response.debug?.modelCalls !== undefined) {
                appendJobMessage(job, `model calls: ${response.debug.modelCalls}`);
            }
            if (response.debug?.stageCalls) {
                appendJobMessage(job, `stage calls: ${response.debug.stageCalls}`);
            }
            if (response.debug?.quotaStatus) {
                appendJobMessage(job, `quota: ${response.debug.quotaStatus}`);
            }
            const nativeRedactions = diagnosticInteger(
                response.debug?.nativeTranscriptRedactions
            );
            if (nativeRedactions > 0) {
                appendJobMessage(
                    job,
                    `redacted ${nativeRedactions} explicit transcript term${nativeRedactions === 1 ? "" : "s"} for Apple Intelligence`
                );
            }
            appendNativeGenerationDiagnostics(job, response.debug);
            appendJobMessage(job, `${label} completed with ${job.text.length} chars`);
        } else {
            job.status = "failed";
            job.error = response?.error || "The native app returned no usable response.";
            appendJobMessage(job, `failed: ${job.error}`);
        }

        job.finishedAt = Date.now();
    })().catch((error) => {
        job.status = "failed";
        job.error = error?.message || "The background job crashed before completion.";
        appendJobMessage(job, `background exception: ${job.error}`);
        job.finishedAt = Date.now();
    });

    return jobResponse(job);
}

function getGenerateJob(jobID) {
    pruneJobs();
    const job = jobs.get(jobID);
    if (!job) {
        return {
            ok: false,
            error: "The generation job expired or could not be found.",
            debug: {
                layer: "background",
                jobId: jobID,
            },
        };
    }

    return jobResponse(job);
}

browser.runtime.onMessage.addListener(async (message, sender) => {
    if (!message?.type) {
        return null;
    }

    debugLog(`Received extension message: ${message.type}`, message);

    switch (message.type) {
    case "ai:getSharedChapters":
        if (typeof message.videoId !== "string" || !/^[A-Za-z0-9_-]{11}$/.test(message.videoId)) {
            return { ok: false, found: false };
        }
        return await withTimeout(sendNative("getSharedChapters", { videoId: message.videoId }), 4500, "Shared chapter lookup timed out.")
            .catch(() => ({ ok: false, found: false }));

    case "ai:getStatus":
        return await statusPayload();

    case "ai:getChapterPreference":
        return await sendNative("getChapterPreference");

    case "ai:openApp":
        return await sendNative("openContainerApp");

    case "ai:copyText":
        return await copyTextToClipboard(message.text);

    case "ai:startGenerate": {
        if (!message.expectedSettings) {
            return { ok: false, error: "Reload this YouTube tab to use the updated extension." };
        }
        const tabID = sender?.tab?.id;
        const generationKey = Number.isInteger(tabID) && typeof message.generationKey === "string" && message.generationKey
            ? `${tabID}:${message.generationKey}`
            : "";
        return startGenerateJob(message.kind, message.transcript, message.transcriptMetadata || {}, message.expectedSettings, generationKey);
    }

    case "ai:getGenerateJob":
        return getGenerateJob(message.jobId);

    default:
        return null;
    }
});
