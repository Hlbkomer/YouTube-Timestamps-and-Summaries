(function (globalScope) {
    const TERMINAL_DETECTION_STATUSES = new Set(["available", "unavailable"]);
    const NATIVE_CHAPTER_DISCOVERY_GRACE_MS = 30 * 1000;
    const SOURCE_ORDERS = {
        preferShared: ["shared", "native", "generated"],
        preferChannel: ["native", "shared", "generated"],
        alwaysGenerate: ["generated", "shared", "native"],
    };

    function normalizedChapterPreference(value) {
        return value === "preferChannel" || value === "alwaysGenerate" ? value : "preferShared";
    }

    function firstAvailableSource(order, statuses) {
        for (const source of order) {
            if (statuses[source] === "available") return source;
            if (statuses[source] !== "unavailable") return "pending";
        }
        return "unavailable";
    }

    function preferredChapterSource({ preference, override, channelStatus, sharedStatus, generatedStatus }) {
        if (override) return override;
        return firstAvailableSource(SOURCE_ORDERS[normalizedChapterPreference(preference)], {
            native: channelStatus,
            shared: sharedStatus,
            generated: preference === "alwaysGenerate" ? generatedStatus : "available",
        });
    }

    function nextChapterSource(preference, current, statuses) {
        const order = SOURCE_ORDERS[normalizedChapterPreference(preference)];
        const index = order.indexOf(current);
        if (index === -1) return "";
        const next = firstAvailableSource([...order.slice(index + 1), ...order.slice(0, index)], statuses);
        return next === "pending" || next === "unavailable" ? "" : next;
    }

    function normalizeDetectionStatus(value, nativeChaptersAvailable = false) {
        if (nativeChaptersAvailable) {
            return "available";
        }

        return value === "pending" || value === "available" || value === "unavailable"
            ? value
            : "unknown";
    }

    function isTerminalDetectionStatus(value) {
        return TERMINAL_DETECTION_STATUSES.has(normalizeDetectionStatus(value));
    }

    function mergeDetectionStatus(previousValue, nextValue, nextNativeChaptersAvailable = false) {
        const previous = normalizeDetectionStatus(previousValue);
        const next = normalizeDetectionStatus(nextValue, nextNativeChaptersAvailable);

        // Availability is a per-video decision. Once resolved, later pending or
        // unknown transport snapshots cannot restart discovery for that video.
        if (isTerminalDetectionStatus(previous)) {
            return previous;
        }

        return next;
    }

    globalScope.YouTubeTimestampsChapterState = {
        NATIVE_CHAPTER_DISCOVERY_GRACE_MS,
        isTerminalDetectionStatus,
        mergeDetectionStatus,
        normalizeDetectionStatus,
        normalizedChapterPreference,
        preferredChapterSource,
        nextChapterSource,
    };

    if (typeof module !== "undefined" && module.exports) {
        module.exports = globalScope.YouTubeTimestampsChapterState;
    }
})(typeof globalThis !== "undefined" ? globalThis : this);
