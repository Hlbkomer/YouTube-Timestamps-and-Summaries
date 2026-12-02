const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.resolve(
    __dirname,
    "../../YouTube Timestamps and Summaries Extension/Resources/content.js",
), "utf8");

function sourceBetween(start, end) {
    const from = source.indexOf(start);
    const to = source.indexOf(end, from + start.length);
    assert.ok(from >= 0 && to > from, `Production source block: ${start}`);
    return source.slice(from, to);
}

// Small DOM fixture for the tag, class, ID and attribute selectors used by the
// production reader. It preserves nested rows and accessibility-only labels.
function element(tagName, attributes = {}, ...children) {
    const node = {
        tagName,
        children,
        parentElement: null,
        isConnected: true,
        get textContent() {
            return children.map(child => typeof child === "string" ? child : child.textContent).join("");
        },
        get innerText() { return this.innerTextValue ?? this.textContent; },
        getAttribute(name) { return attributes[name] ?? null; },
        getBoundingClientRect() {
            return { width: attributes.hidden ? 0 : 100, height: attributes.hidden ? 0 : 100 };
        },
        matches(selector) {
            return selector.split(",").some(part => {
                const tag = part.trim().match(/^[\w-]+/);
                if (tag && tag[0] !== tagName) return false;
                const id = part.match(/#([\w-]+)/);
                if (id && attributes.id !== id[1]) return false;
                const classes = [...part.matchAll(/\.([\w-]+)/g)].map(match => match[1]);
                if (!classes.every(name => (attributes.class || "").split(/\s+/).includes(name))) return false;
                for (const attr of part.matchAll(/\[([\w-]+)(?:(\*=|\$=|=)["']([^"']*)["']( i)?)?\]/g)) {
                    let value = attributes[attr[1]];
                    if (value === undefined) return false;
                    if (!attr[2]) continue;
                    let expected = attr[3];
                    if (attr[4]) { value = value.toLowerCase(); expected = expected.toLowerCase(); }
                    if (attr[2] === "=" && value !== expected) return false;
                    if (attr[2] === "*=" && !value.includes(expected)) return false;
                    if (attr[2] === "$=" && !value.endsWith(expected)) return false;
                }
                return true;
            });
        },
        querySelectorAll(selector) {
            const result = [];
            for (const child of children.filter(child => typeof child !== "string")) {
                if (child.matches(selector)) result.push(child);
                result.push(...child.querySelectorAll(selector));
            }
            return result;
        },
        querySelector(selector) { return this.querySelectorAll(selector)[0] || null; },
        closest(selector) {
            for (let current = this; current; current = current.parentElement) {
                if (current.matches(selector)) return current;
            }
            return null;
        },
        contains(other) {
            return this === other || children.some(child => typeof child !== "string" && child.contains(other));
        },
    };
    for (const child of children.filter(child => typeof child !== "string")) child.parentElement = node;
    return node;
}

function modernRow(time, text, { textClass = "ytAttributedStringHost", accessibleTime = "1 second" } = {}) {
    return element("transcript-segment-view-model", { class: "ytwTranscriptSegmentViewModelHost" },
        element("div", { class: "ytwTranscriptSegmentViewModelTimestamp", "aria-hidden": "true" }, time),
        element("div", { class: "ytwTranscriptSegmentViewModelTimestampA11yLabel" }, accessibleTime),
        element("span", { class: textClass, role: "text" }, text),
    );
}

function reader(...roots) {
    const context = vm.createContext({
        document: element("document", {}, ...roots),
        window: { getComputedStyle: node => ({ display: node.getAttribute("hidden") ? "none" : "block" }) },
    });
    vm.runInContext([
        sourceBetween("const NATIVE_TRANSCRIPT_PANEL_SELECTORS =", "const NATIVE_TRANSCRIPT_OPEN_BUTTON_SELECTORS ="),
        sourceBetween("function formatTranscriptTime(", "function parseJSONTranscript("),
        sourceBetween("function parseTranscriptTimeString(", "function findTranscriptParams("),
        sourceBetween("function uniqueElements(", "function visibleText("),
        sourceBetween("function transcriptTimeMatch(", "function actionableTranscriptButton("),
        "globalThis.reader = { readNativeTranscriptPanel, nativeTranscriptDOMSummary };",
    ].join("\n"), context);
    return context.reader;
}

function plain(value) { return JSON.parse(JSON.stringify(value)); }

test("modern targetless transcript rows are read even when the legacy panel is empty", () => {
    const legacyStub = element("ytd-engagement-panel-section-list-renderer", {
        "target-id": "PAmodern_transcript_view", hidden: "true",
    }, "Transcript");
    const modernPanel = element("yt-section-list-renderer", {},
        modernRow("0:01", "First idea"),
        modernRow("1:02", "Second idea", { accessibleTime: "1 minute, 2 seconds" }),
    );
    const result = plain(reader(legacyStub, modernPanel).readNativeTranscriptPanel());
    assert.equal(result.text, "[00:01] First idea\n[01:02] Second idea");
    assert.equal(result.lineCount, 2);
});

test("modern transcript rows also support the earlier attributed-string text class", () => {
    const panel = element("yt-section-list-renderer", { "data-target-id": "PAmodern_transcript_view" },
        modernRow("1:02:03", "Long video", { textClass: "yt-core-attributed-string" }),
    );
    assert.equal(reader(panel).readNativeTranscriptPanel().text, "[1:02:03] Long video");
});

test("classic transcript markup still returns timestamped text", () => {
    const row = element("ytd-transcript-segment-renderer", {},
        element("div", { class: "segment-timestamp" }, "0:00"),
        element("yt-formatted-string", { class: "segment-text" }, "Classic transcript"),
    );
    const panel = element("ytd-transcript-renderer", {}, row);
    assert.equal(reader(panel).readNativeTranscriptPanel().text, "[00:00] Classic transcript");
});

test("structured rows exclude accessibility time labels and nested-root duplicates", () => {
    const section = element("yt-section-list-renderer", { "data-target-id": "PAmodern_transcript_view" },
        modernRow("0:01", "Actual words"),
    );
    section.innerTextValue = "0:01\n1 second\nActual words";
    const outer = element("ytd-engagement-panel-section-list-renderer", {
        visibility: "ENGAGEMENT_PANEL_VISIBILITY_EXPANDED",
    }, section);
    outer.innerTextValue = section.innerTextValue;
    const parser = reader(outer);
    assert.equal(parser.readNativeTranscriptPanel().text, "[00:01] Actual words");
    assert.equal(parser.readNativeTranscriptPanel().lineCount, 1);
    assert.match(parser.nativeTranscriptDOMSummary(), /segments=1, textNodes=1, timestampNodes=1/);
});

test("a timestamp mentioned in speech cannot become a missing cue time", () => {
    const row = element("transcript-segment-view-model", {},
        element("span", { class: "ytAttributedStringHost", role: "text" }, "Return at 3:00 tomorrow"),
    );
    assert.equal(reader(element("yt-section-list-renderer", {}, row)).readNativeTranscriptPanel(), null);
});

test("empty structured rows cannot turn accessibility labels into transcript content", () => {
    const panel = element("yt-section-list-renderer", {}, modernRow("0:01", ""));
    assert.equal(reader(panel).readNativeTranscriptPanel(), null);
});

test("unrelated watch-page text is not harvested as transcript rows", () => {
    const description = element("div", {},
        element("span", { class: "yt-core-attributed-string" }, "0:10 A chapter in the description"),
    );
    assert.equal(reader(description).readNativeTranscriptPanel(), null);
});

test("the older plain-text transcript fallback remains available", () => {
    const panel = element("div", { id: "segments-container" }, "0:01\nPlain transcript text");
    assert.equal(reader(panel).readNativeTranscriptPanel().text, "[00:01] Plain transcript text");
});

for (const failure of ["request rejected", "empty result"]) {
    test(`generation reports retrieval failure for ${failure}, not transcript absence`, async () => {
        const state = {
            errors: {}, debug: {}, isLoading: {}, generationDurationsMs: {}, generationEngineLabels: {},
            generationIDs: { timestamps: 0 },
            settings: {},
        };
        const context = vm.createContext({
            state,
            canStartGeneration: () => true,
            getVideoKey: () => "R1pem1wABlk",
            shouldWaitForChapterDiscovery: () => false,
            applyPreferredChapters: () => false,
            restoreCachedGenerationText: () => false,
            render() {}, logDebug() {},
            beginGeneratedChapterFallback() {},
            isCurrentGeneration: () => true,
            transcriptOrchestrator: {
                get: async () => {
                    if (failure === "request rejected") throw new Error("400 FAILED_PRECONDITION");
                    return null;
                },
            },
        });
        const start = source.indexOf("async function generate(kind)");
        const next = /\n(?:async )?function /g;
        next.lastIndex = start + 1;
        const end = next.exec(source)?.index ?? source.length;
        vm.runInContext(sourceBetween("function generationSelection(", "function videoGenerationCachePrefix(") + source.slice(start, end), context);
        await context.generate("timestamps");
        assert.equal(state.isLoading.timestamps, false);
        assert.equal(state.errors.timestamps, "Couldn’t retrieve this video’s transcript from YouTube.");
    });
}
