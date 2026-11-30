(function (globalScope) {
    const LOOKUP_TIMEOUT_MS = 5000;

    function parseDocument(response, videoKey, durationSeconds = 0) {
        if (!response?.ok || !response.found || response.videoId !== videoKey
            || !Array.isArray(response.chapters) || response.chapters.length < 2 || response.chapters.length > 300) return null;
        const chapters = [];
        for (const row of response.chapters) {
            const seconds = row?.startSeconds;
            const label = typeof row?.title === "string" ? row.title.trim() : "";
            if (!Number.isInteger(seconds) || seconds < 0 || seconds > 359999
                || !label || Array.from(label).length > 300 || /[\u0000-\u001f\u007f-\u009f]/.test(label)
                || (durationSeconds > 0 && seconds >= durationSeconds)
                || (chapters.length && seconds <= chapters.at(-1).seconds)) return null;
            const hours = Math.floor(seconds / 3600);
            const minutes = Math.floor(seconds / 60) % 60;
            const remainder = String(seconds % 60).padStart(2, "0");
            const time = hours ? `${hours}:${String(minutes).padStart(2, "0")}:${remainder}` : `${String(minutes).padStart(2, "0")}:${remainder}`;
            chapters.push({ time, seconds, label });
        }
        return { chapters };
    }

    function createLookup({ request, getDuration = () => 0, timeoutMs = LOOKUP_TIMEOUT_MS } = {}) {
        const completed = new Map();
        const pending = new Map();

        function get(videoKey) {
            if (!/^[A-Za-z0-9_-]{11}$/.test(videoKey || "")) return Promise.resolve(null);
            if (completed.has(videoKey)) return Promise.resolve(completed.get(videoKey));
            if (pending.has(videoKey)) return pending.get(videoKey).promise;
            let timer;
            let cancel;
            const cancelled = new Promise((resolve) => { cancel = () => resolve(null); });
            const entry = { cancel, promise: null };
            entry.promise = Promise.race([
                Promise.resolve().then(() => request(videoKey)).then((response) => parseDocument(response, videoKey, getDuration(videoKey))),
                new Promise((resolve) => { timer = setTimeout(() => resolve(null), timeoutMs); }),
                cancelled,
            ]).catch(() => null).then((result) => {
                if (pending.get(videoKey) === entry) completed.set(videoKey, result);
                return result;
            }).finally(() => {
                clearTimeout(timer);
                if (pending.get(videoKey) === entry) pending.delete(videoKey);
            });
            pending.set(videoKey, entry);
            return entry.promise;
        }

        function forget(videoKey) {
            pending.get(videoKey)?.cancel();
            pending.delete(videoKey);
            completed.delete(videoKey);
        }

        return { get, peek: (videoKey) => completed.get(videoKey),
            status: (videoKey) => pending.has(videoKey) ? "pending" : completed.has(videoKey) ? (completed.get(videoKey) ? "available" : "unavailable") : "unknown",
            forget,
            cancelExcept(videoKey) { for (const key of pending.keys()) if (key !== videoKey) forget(key); },
        };
    }

    const api = { LOOKUP_TIMEOUT_MS, parseDocument, createLookup };
    globalScope.YouTubeTimestampsSharedChapters = api;
    if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
