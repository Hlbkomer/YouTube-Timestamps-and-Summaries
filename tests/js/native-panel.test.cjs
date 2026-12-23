const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const pageControls = require("../../YouTube Timestamps and Summaries Extension/Resources/page-controls.js");

const { createNativePanelController, createPanelCloseLifecycle } = require(
    "../../YouTube Timestamps and Summaries Extension/Resources/native-panel.js",
);

function button(label) {
    const attributes = new Map([["aria-label", label]]);
    return {
        clickCount: 0,
        textContent: label,
        style: { display: "", removeProperty(name) { delete this[name]; } },
        click() { this.clickCount += 1; },
        getAttribute: (name) => attributes.get(name) ?? null,
        hasAttribute: (name) => attributes.has(name),
        setAttribute: (name, value) => attributes.set(name, value),
        removeAttribute: (name) => attributes.delete(name),
        toggleAttribute(name, force) {
            if (force) attributes.set(name, "");
            else attributes.delete(name);
        },
    };
}

function tabList(labels) {
    const buttons = labels.map(button);
    return {
        children: [],
        dataset: {},
        addEventListener() {},
        querySelector: () => ({ querySelector: () => null }),
        querySelectorAll(selector) {
            if (selector?.startsWith("[data-yts-native-tab-wrapper]")) return [];
            return buttons;
        },
    };
}

function panel({ title = "", targetID = "", labels = [], hasMacroMarkers = false, header = null } = {}) {
    const contentAttributes = new Set();
    const content = {
        id: "content",
        removeAttribute(name) {
            contentAttributes.delete(name);
        },
        toggleAttribute(name, force) {
            if (force) contentAttributes.add(name);
            else contentAttributes.delete(name);
        },
    };
    const tabs = labels.length > 0 ? tabList(labels) : null;
    const attributes = new Map([
        ["visibility", "ENGAGEMENT_PANEL_VISIBILITY_HIDDEN"],
    ]);
    if (targetID) {
        attributes.set("target-id", targetID);
    }

    return {
        children: [content],
        hidden: false,
        isConnected: true,
        style: {
            display: "",
            removeProperty() {},
        },
        getAttribute(name) {
            return attributes.get(name) ?? null;
        },
        setAttribute(name, value) {
            attributes.set(name, value);
        },
        removeAttribute(name) {
            attributes.delete(name);
        },
        toggleAttribute(name, force) {
            if (force) attributes.set(name, "");
            else attributes.delete(name);
        },
        querySelector(selector) {
            if (selector.includes("#title")) {
                return title ? { textContent: title } : null;
            }
            if (selector.includes("[role='tablist']")) {
                return tabs;
            }
            if (selector.includes("ytd-macro-markers")) {
                return hasMacroMarkers ? {} : null;
            }
            if (selector.includes("ytd-engagement-panel-title-header-renderer") || selector === "#header") {
                return header;
            }
            return null;
        },
    };
}

function controllerFor(panels, state, overrides = {}) {
    const document = {
        getElementById: () => ({}),
        querySelectorAll(selector) {
            if (selector === "ytd-engagement-panel-section-list-renderer") return panels;
            if (selector === "[data-yts-native-sibling-suppressed]") {
                return panels.filter((panel) => panel.getAttribute("data-yts-native-sibling-suppressed") !== null);
            }
            return [];
        },
    };

    return createNativePanelController({
        document,
        window: {
            getComputedStyle: () => ({ display: "block", visibility: "visible" }),
            clearTimeout() {},
            setTimeout(callback) {
                callback();
                return 1;
            },
        },
        sidebarHostID: "test-host",
        getState: () => state,
        getExtensionTab: () => state.selectedSidebarTab || "timestamps",
        getPanelHost: () => null,
        querySelectorAllSafe(root, selector) {
            return Array.from(root?.querySelectorAll?.(selector) || []);
        },
        normalizeText: (value) => String(value || "").trim(),
        visibleText: (element) => element?.textContent || element?.getAttribute?.("aria-label") || "",
        cachedTranscriptCopyText: () => "Transcript",
        transcriptCopyText: () => "Transcript",
        copyButtonLabel: () => "Copy",
        hasCopyText: () => true,
        copyIcon: () => "",
        selectTab: (kind) => { state.selectedSidebarTab = kind; return true; },
        ...overrides,
    });
}

test("native panel mounting does not mistake the chapter-data sibling for the parent shell", () => {
    const chapterDataPanel = panel({
        title: "Chapters",
        targetID: "engagement-panel-macro-markers-description-chapters",
        hasMacroMarkers: true,
    });
    const parentPanel = panel({
        title: "In this video",
        labels: ["Timeline", "Chapters", "Transcript"],
    });
    const controller = controllerFor([chapterDataPanel, parentPanel], {});

    assert.equal(controller.getMount()?.panel, parentPanel);
});

test("native panel mounting recognizes a localized parent shell by its tab row", () => {
    const parentPanel = panel({
        title: "",
        labels: ["Prepis"],
    });
    const controller = controllerFor([parentPanel], {});

    assert.equal(controller.getMount()?.panel, parentPanel);
    assert.equal(controller.hasNativeOwnedTab("transcript"), true);
});

test("a stale shell cannot take the sidebar from a complete visible replacement", () => {
    const incomplete = panel({ title: "In this video" });
    const hidden = panel({ title: "In this video", labels: ["Chapters", "Transcript"] });
    const replacement = panel({ title: "In this video", labels: ["Chapters", "Transcript"] });
    replacement.setAttribute("visibility", "ENGAGEMENT_PANEL_VISIBILITY_EXPANDED");

    assert.equal(controllerFor([incomplete, hidden, replacement], {}).getMount()?.panel, replacement);
    assert.equal(controllerFor([hidden, replacement], {}).getMount()?.panel, replacement);
});

test("a second shell keeps the visible sidebar and replaces it only after it becomes hidden", () => {
    const mounted = panel({ title: "In this video", labels: ["Chapters", "Transcript"] });
    const incoming = panel({ title: "In this video", labels: ["Chapters", "Transcript"] });
    const controller = controllerFor([mounted, incoming], {}, {
        getPanelHost: () => ({ parentElement: mounted }),
    });

    assert.equal(controller.open(controller.getMount()), true);
    incoming.setAttribute("visibility", "ENGAGEMENT_PANEL_VISIBILITY_EXPANDED");
    assert.equal(controller.getMount()?.panel, mounted);

    mounted.setAttribute("visibility", "ENGAGEMENT_PANEL_VISIBILITY_HIDDEN");
    assert.equal(controller.getMount()?.panel, incoming);
});

test("native panel mounting rejects Description surfaces with tab-list-like markup", () => {
    const targetlessDescription = panel({
        title: "Description",
        labels: ["Likes", "Views"],
    });
    const targetedDescription = panel({
        title: "Description",
        targetID: "engagement-panel-structured-description",
        labels: ["Kapitoly", "Prepis"],
    });
    const initializingDescription = panel({
        title: "In this video",
        targetID: "engagement-panel-structured-description",
        labels: ["Chapters", "Transcript"],
    });

    assert.equal(controllerFor([targetlessDescription], {}).getMount(), null);
    assert.equal(controllerFor([targetedDescription], {}).getMount(), null);
    assert.equal(controllerFor([initializingDescription], {}).getMount(), null);
});

test("an empty native shell cannot be opened without usable analysis evidence", () => {
    const parentPanel = panel({
        title: "In this video",
        labels: ["Transcript"],
    });
    const controller = controllerFor([parentPanel], {}, {
        canUseNativePanel: () => false,
    });

    assert.equal(controller.getMount()?.panel, parentPanel);
    assert.equal(controller.open(controller.getMount()), false);
    assert.equal(parentPanel.getAttribute("visibility"), "ENGAGEMENT_PANEL_VISIBILITY_HIDDEN");
});

test("transcript discovery never expands a generic Description panel", () => {
    const contentSource = fs.readFileSync(path.resolve(
        __dirname,
        "../../YouTube Timestamps and Summaries Extension/Resources/content.js",
    ), "utf8");

    assert.doesNotMatch(
        contentSource,
        /DESCRIPTION_EXPAND_BUTTON_SELECTORS|descriptionExpandButtons|expanding YouTube description/,
    );
    assert.match(
        contentSource,
        /transcriptOpenControl\(\s*nativeTranscriptOpenButtons\(\),\s*nativeTranscriptSectionOpenButtons\(\),\s*visibleText\s*\)/,
    );
    assert.match(
        contentSource,
        /nativeTranscriptSectionOpenButtons\(\)[\s\S]{0,700}isTranscriptOpenControlLabel\(visibleText\(element\)\)/,
    );
    assert.match(
        contentSource,
        /function chapterGenerationSurfaceAvailable\(videoKey\) \{[\s\S]{0,160}Boolean\(nativePanel\.getMount\(\)\) && nativePanelContentAvailable\(videoKey\)/,
    );
    assert.match(
        contentSource,
        /panelHost\?\.dataset\.ytsPlacement === "native"[\s\S]{0,250}!nativeMount[\s\S]{0,120}!nativePanelContentAvailable\(nextVideoKey\)/,
    );
});

test("Key moments is treated as a YouTube chapter source but uses the compact extension tab", () => {
    const parentPanel = panel({
        title: "In this video",
        labels: ["Key moments", "Transcript"],
    });
    const state = {
        activeTab: "timestamps",
        timestampsSource: "youtubeChapters",
    };
    const controller = controllerFor([parentPanel], state);

    assert.equal(controller.hasNativeOwnedTab("chapters"), true);
    assert.deepEqual(controller.extensionTabKinds(), ["timestamps", "summary"]);
});

test("a standalone Key moments panel keeps lazy chapter discovery pending", () => {
    const keyMomentsPanel = panel({ title: "Key moments" });
    const parentPanel = panel({
        title: "In this video",
        labels: ["Transcript", "Timeline"],
    });
    const controller = controllerFor([keyMomentsPanel, parentPanel], {});

    assert.equal(controller.hasNativeChapterSurface(), true);
});

test("localized Key moments labels are recognized as chapter surfaces", () => {
    const keyMomentsPanel = panel({ title: "Moments clés" });
    const controller = controllerFor([keyMomentsPanel], {});

    assert.equal(controller.hasNativeChapterSurface(), true);
});

test("a restored Transcript opens once and a delayed native repaint honors the latest click", () => {
    const surface = panel({ title: "In this video", labels: ["Transcript"] });
    const row = surface.querySelector("[role='tablist']");
    const [transcript] = row.querySelectorAll();
    const attributes = new Map([["aria-label", "Transcript"], ["aria-selected", "false"]]);
    const container = { hasAttribute: () => false, toggleAttribute() {} };
    transcript.getAttribute = (name) => attributes.get(name) ?? null;
    transcript.hasAttribute = (name) => attributes.has(name);
    transcript.setAttribute = (name, value) => attributes.set(name, value);
    transcript.closest = (selector) => selector === "[role='tab'], button" ? transcript : container;

    let listener;
    const nativeClick = transcript.click.bind(transcript);
    transcript.click = () => {
        nativeClick();
        listener?.({ target: transcript, isTrusted: false });
        attributes.set("aria-selected", "true");
    };
    row.addEventListener = (_, callback) => { listener = callback; };
    row.querySelectorAll = (selector) => selector.includes("button") ? [transcript] : [];

    const state = { selectedSidebarTab: "transcript" };
    const selections = [];
    const timers = new Map();
    let nextTimer = 0;
    const document = {
        hidden: true,
        getElementById: () => ({}),
        querySelectorAll: (selector) => selector === "ytd-engagement-panel-section-list-renderer" ? [surface] : [],
    };
    const host = { dataset: { ytsPlacement: "native" }, style: { removeProperty() {} } };
    const controller = controllerFor([surface], state, {
        document,
        getPanelHost: () => host,
        window: {
            getComputedStyle: () => ({ display: "block", visibility: "visible" }),
            setTimeout(callback) { timers.set(++nextTimer, callback); return nextTimer; },
            clearTimeout: (id) => timers.delete(id),
        },
        selectTab: (kind) => { selections.push(kind); state.selectedSidebarTab = kind; return true; },
        selectExtensionTab: (kind) => { selections.push(kind); state.selectedSidebarTab = kind; },
    });

    controller.restoreTranscriptOnMount(true);
    assert.equal(controller.open(controller.getMount()), true);
    assert.equal(transcript.clickCount, 0);
    document.hidden = false;
    assert.equal(controller.open(controller.getMount()), true);
    controller.syncTabs();
    assert.equal(host.hidden, true);
    controller.open(controller.getMount());
    assert.equal(transcript.clickCount, 1);
    assert.deepEqual(selections, []);

    state.selectedSidebarTab = "summary";
    controller.syncTabs();
    controller.openTranscript(controller.getMount());
    assert.equal(state.selectedSidebarTab, "summary");
    assert.equal(host.hidden, false);
    assert.equal(timers.size, 0);

    listener({ target: transcript, isTrusted: true });
    assert.equal(state.selectedSidebarTab, "transcript");
    listener({
        target: { closest: () => ({ getAttribute: () => "summary" }) },
        isTrusted: true,
        preventDefault() {},
        stopPropagation() {},
    });
    for (const [id, callback] of timers) {
        timers.delete(id);
        callback();
    }
    assert.deepEqual(selections, ["transcript", "summary"]);
    assert.equal(state.selectedSidebarTab, "summary");
    assert.equal(host.hidden, false);
    assert.equal(attributes.get("aria-selected"), "false");
});

test("reconciliation does not reopen a hidden panel after selecting a YouTube-owned surface", () => {
    const parentPanel = panel({
        title: "In this video",
        labels: ["Timeline", "Chapters", "Transcript"],
    });
    const state = {
        selectedSidebarTab: "timeline",
        nativePanelDismissed: false,
    };
    const controller = controllerFor([parentPanel], state);
    const mount = controller.getMount();

    assert.equal(controller.open(mount), false);
    assert.equal(parentPanel.getAttribute("visibility"), "ENGAGEMENT_PANEL_VISIBILITY_HIDDEN");
});

test("native close remains latched until the panel was actually hidden", () => {
    const lifecycle = createPanelCloseLifecycle();

    lifecycle.begin();
    assert.deepEqual(
        lifecycle.reconcile({ dismissed: true, visible: true }),
        { blockOpen: true, reopened: false },
    );
    assert.deepEqual(
        lifecycle.reconcile({ dismissed: true, visible: false }),
        { blockOpen: true, reopened: false },
    );
    assert.deepEqual(
        lifecycle.reconcile({ dismissed: true, visible: true }),
        { blockOpen: false, reopened: true },
    );
});

test("the page Show transcript command reuses the integrated native Transcript tab", () => {
    const parentPanel = panel({
        title: "In this video",
        labels: ["Transcript"],
    });
    const state = {
        selectedSidebarTab: "timestamps",
        nativePanelDismissed: true,
    };
    const controller = controllerFor([parentPanel], state);
    const transcriptButton = controller.getMount().tabList.querySelectorAll()[0];
    const calls = [];
    const trigger = {
        textContent: "Show transcript",
        getAttribute: () => null,
    };
    const event = {
        isTrusted: true,
        target: {
            closest(selector) {
                if (selector === "ytd-video-description-transcript-section-renderer") {
                    return {};
                }
                if (selector === "button, [role='button']") {
                    return trigger;
                }
                return null;
            },
        },
        preventDefault: () => calls.push("preventDefault"),
        stopPropagation: () => calls.push("stopPropagation"),
        stopImmediatePropagation: () => calls.push("stopImmediatePropagation"),
    };

    assert.equal(controller.handlePageTranscriptOpenClick(event), true);
    assert.equal(parentPanel.getAttribute("visibility"), "ENGAGEMENT_PANEL_VISIBILITY_EXPANDED");
    assert.equal(state.nativePanelDismissed, false);
    assert.equal(state.selectedSidebarTab, "transcript");
    assert.equal(transcriptButton.clickCount, 1);
    assert.deepEqual(calls, ["preventDefault", "stopPropagation", "stopImmediatePropagation"]);
});

test("an auto-opened native shell is hidden if YouTube reuses it as Description", () => {
    const parentPanel = panel({
        title: "In this video",
        labels: ["Transcript"],
    });
    const state = {
        selectedSidebarTab: "timestamps",
        nativePanelDismissed: true,
    };
    const controller = controllerFor([parentPanel], state);
    const trigger = {
        textContent: "Show transcript",
        getAttribute: () => null,
    };
    const event = {
        isTrusted: true,
        target: {
            closest(selector) {
                if (selector === "ytd-video-description-transcript-section-renderer") {
                    return {};
                }
                if (selector === "button, [role='button']") {
                    return trigger;
                }
                return null;
            },
        },
        preventDefault() {},
        stopPropagation() {},
        stopImmediatePropagation() {},
    };

    assert.equal(controller.handlePageTranscriptOpenClick(event), true);
    assert.equal(parentPanel.getAttribute("visibility"), "ENGAGEMENT_PANEL_VISIBILITY_EXPANDED");

    parentPanel.setAttribute("target-id", "engagement-panel-structured-description");
    controller.syncTabs();

    assert.equal(controller.getMount(), null);
    assert.equal(parentPanel.hidden, true);
    assert.equal(parentPanel.getAttribute("visibility"), "ENGAGEMENT_PANEL_VISIBILITY_HIDDEN");
});

function closeSurface(title, targetID = "") {
    const closeTarget = {};
    const closeControl = {
        closest() {
            return this;
        },
        contains(target) {
            return target === closeTarget;
        },
    };
    const copyButton = { ...button("Copy"), dataset: {}, addEventListener() {} };
    const actions = { addEventListener() {}, querySelector: () => copyButton };
    const header = {
        querySelector: () => actions,
        querySelectorAll() {
            return [closeControl];
        },
    };
    const surface = panel({
        title,
        targetID,
        labels: title === "In this video" ? ["Transcript"] : [],
        header,
    });
    closeTarget.closest = (selector) => (
        selector === "ytd-engagement-panel-section-list-renderer" ? surface : null
    );
    return { closeTarget, surface };
}

test("the integrated sidebar suppresses a transcript sibling and leaves Description visible", () => {
    const parentPanel = panel({ title: "In this video", labels: ["Transcript"] });
    const transcript = panel({ targetID: "PAmodern_transcript_view" });
    const description = panel({ targetID: "engagement-panel-structured-description" });
    const marker = "data-yts-native-sibling-suppressed";
    for (const surface of [transcript, description]) {
        surface.setAttribute("visibility", "ENGAGEMENT_PANEL_VISIBILITY_EXPANDED");
    }

    const state = { selectedSidebarTab: "summary" };
    const host = { parentElement: parentPanel };
    const controller = controllerFor([parentPanel, transcript, description], state, { getPanelHost: () => host });
    controller.syncContentVisibility(controller.getMount());
    assert.equal(transcript.getAttribute(marker), "");
    assert.equal(description.getAttribute(marker), null);
});

test("a rebuilt Channel panel cannot cover mounted generated chapters even in another wrapper", () => {
    const parentPanel = panel({ title: "In this video", labels: ["Chapters", "Transcript"] });
    const channel = panel({ targetID: "engagement-panel-macro-markers-description-chapters" });
    const marker = "data-yts-native-sibling-suppressed";
    parentPanel.parentElement = {};
    channel.parentElement = {};
    channel.setAttribute("visibility", "ENGAGEMENT_PANEL_VISIBILITY_EXPANDED");

    const state = { selectedSidebarTab: "timestamps", timestampsSource: "generated" };
    const host = { parentElement: parentPanel };
    const controller = controllerFor([parentPanel, channel], state, { getPanelHost: () => host });
    controller.syncContentVisibility(controller.getMount());
    assert.equal(channel.getAttribute(marker), "");

    state.selectedSidebarTab = "transcript";
    controller.syncContentVisibility(controller.getMount());
    assert.equal(channel.getAttribute(marker), null);
});

test("a native Chapters chip routes to the compact Chapters view without selecting a source", () => {
    const parentPanel = panel({ title: "In this video", labels: ["Chapters", "Transcript"] });
    const row = parentPanel.querySelector("[role='tablist']");
    const [chapterChip] = row.querySelectorAll();
    chapterChip.closest = () => chapterChip;
    let click;
    row.addEventListener = (_, callback) => { click = callback; };
    const state = { selectedSidebarTab: "timestamps", timestampsSource: "generated" };
    const extensionSelections = [];
    const controller = controllerFor([parentPanel], state, {
        selectExtensionTab: (kind) => extensionSelections.push(kind),
    });
    controller.syncTabs();

    let prevented = false;
    click({
        isTrusted: true,
        target: chapterChip,
        preventDefault: () => { prevented = true; },
        stopPropagation() {},
    });
    assert.equal(prevented, true);
    assert.deepEqual(extensionSelections, ["timestamps"]);
    assert.equal(state.selectedSidebarTab, "timestamps");
    assert.equal(state.timestampsSource, "generated");
});

test("Close hides an integrated shell that YouTube still considers closed", () => {
    const { closeTarget, surface: parentPanel } = closeSurface("In this video");
    parentPanel.setAttribute("visibility", "ENGAGEMENT_PANEL_VISIBILITY_EXPANDED");
    const state = {
        selectedSidebarTab: "timestamps",
        nativePanelDismissed: false,
    };
    const controller = controllerFor([parentPanel], state);

    assert.equal(controller.handlePagePanelCloseClick({ target: closeTarget }), true);
    assert.equal(state.nativePanelDismissed, true);
    assert.equal(state.selectedSidebarTab, "timestamps");
    assert.equal(parentPanel.hidden, true);
    assert.equal(parentPanel.getAttribute("visibility"), "ENGAGEMENT_PANEL_VISIBILITY_HIDDEN");
});

test("closing a reopened Transcript surface also dismisses the integrated shell beneath it", () => {
    const { surface: parentPanel } = closeSurface("In this video");
    const { closeTarget, surface: transcriptPanel } = closeSurface(
        "Transcript",
        "PAmodern_transcript_view",
    );
    parentPanel.setAttribute("visibility", "ENGAGEMENT_PANEL_VISIBILITY_EXPANDED");
    transcriptPanel.setAttribute("visibility", "ENGAGEMENT_PANEL_VISIBILITY_EXPANDED");
    const state = {
        selectedSidebarTab: "transcript",
        nativePanelDismissed: false,
    };
    const controller = controllerFor([parentPanel, transcriptPanel], state);

    assert.equal(controller.handlePagePanelCloseClick({ target: closeTarget }), true);
    assert.equal(state.nativePanelDismissed, true);
    assert.equal(parentPanel.hidden, true);
    assert.equal(parentPanel.getAttribute("visibility"), "ENGAGEMENT_PANEL_VISIBILITY_HIDDEN");
});

test("Close remains deterministic across repeated Show transcript reopen cycles", () => {
    const { closeTarget, surface: parentPanel } = closeSurface("In this video");
    parentPanel.setAttribute("visibility", "ENGAGEMENT_PANEL_VISIBILITY_EXPANDED");
    const state = {
        selectedSidebarTab: "timestamps",
        nativePanelDismissed: false,
        copyFeedback: {},
    };
    const controller = controllerFor([parentPanel], state);
    const trigger = {
        textContent: "Show transcript",
        getAttribute: () => null,
    };
    const reopenEvent = {
        isTrusted: true,
        target: {
            closest(selector) {
                if (selector === "ytd-video-description-transcript-section-renderer") {
                    return {};
                }
                if (selector === "button, [role='button']") {
                    return trigger;
                }
                return null;
            },
        },
        preventDefault() {},
        stopPropagation() {},
        stopImmediatePropagation() {},
    };

    for (let cycle = 0; cycle < 3; cycle += 1) {
        assert.equal(controller.handlePagePanelCloseClick({ target: closeTarget }), true);
        assert.equal(parentPanel.hidden, true);
        assert.equal(state.nativePanelDismissed, true);

        assert.equal(controller.handlePageTranscriptOpenClick(reopenEvent), true);
        assert.equal(parentPanel.hidden, false);
        assert.equal(parentPanel.getAttribute("visibility"), "ENGAGEMENT_PANEL_VISIBILITY_EXPANDED");
        assert.equal(state.nativePanelDismissed, false);
    }

    assert.equal(controller.handlePagePanelCloseClick({ target: closeTarget }), true);
    assert.equal(parentPanel.hidden, true);
    assert.equal(state.nativePanelDismissed, true);
});

test("resolved chapter sources refresh the in-panel source footer without popup state", () => {
    const contentSource = fs.readFileSync(path.resolve(
        __dirname,
        "../../YouTube Timestamps and Summaries Extension/Resources/content.js",
    ), "utf8");

    assert.match(
        contentSource,
        /detection\.status = nextStatus;[\s\S]{0,120}scheduleChapterSourceFooterRefresh\(videoKey\);/,
    );
    assert.match(contentSource, /data-chapter-source-switch="\$\{escapeHTML\(sourceSwitch\.source\)\}"/);
    assert.match(contentSource, /"View generated chapters"/);
    assert.match(contentSource, /"Generate chapters from transcript"/);
    assert.match(contentSource, /label: "View channel chapters"/);
    assert.match(contentSource, /const hasCachedGeneratedChapters = Boolean\(cachedGenerationResult\(videoKey, "timestamps"\)\?\.text\)/);
    assert.match(
        contentSource,
        /function chapterSourceSwitch\(kind\)[\s\S]{0,530}chapterState\.nextChapterSource\(state\.chapterPreference, currentSource,/,
    );
    assert.match(
        contentSource,
        /function defaultActiveTab\(\) \{\s*if \(hasReusedChapterResult\(\)\) \{/,
    );
    assert.doesNotMatch(contentSource, /notifyPageActionsChanged/);
});

test("sidebar and native controls use delegated capture handlers that survive rerenders", () => {
    const contentSource = fs.readFileSync(path.resolve(
        __dirname,
        "../../YouTube Timestamps and Summaries Extension/Resources/content.js",
    ), "utf8");
    const nativePanelSource = fs.readFileSync(path.resolve(
        __dirname,
        "../../YouTube Timestamps and Summaries Extension/Resources/native-panel.js",
    ), "utf8");

    assert.match(contentSource, /root\.addEventListener\("click", handlePanelControlClick, true\)/);
    assert.match(contentSource, /void copyActiveResult\(\)/);
    assert.match(nativePanelSource, /const extensionKind = target\.getAttribute\(NATIVE_PANEL_TAB_ATTRIBUTE\)/);
    assert.match(nativePanelSource, /deps\.selectExtensionTab\(extensionKind \|\| "timestamps"\)/);
    assert.match(nativePanelSource, /void deps\.copyHeaderResult\(\)/);
});

test("native Transcript and Timeline tabs remain routed through YouTube", () => {
    const nativePanelSource = fs.readFileSync(path.resolve(
        __dirname,
        "../../YouTube Timestamps and Summaries Extension/Resources/native-panel.js",
    ), "utf8");

    assert.match(nativePanelSource, /event\.target\?\.closest\?\.\("\[role='tab'\], button"\)/);
    assert.match(nativePanelSource, /if \(event\.isTrusted && \(nativeKind === "transcript" \|\| nativeKind === "timeline"\)\)/);
    assert.match(nativePanelSource, /selectNativeTab\(nativeKind\);/);
});

test("a preserved native header copy control is rewired after the script reloads", () => {
    const listeners = new Map();
    const attributes = new Map([
        ["data-yts-native-header-action", ""],
    ]);
    const buttonAttributes = new Map([
        ["data-yts-native-header-copy", ""],
    ]);
    const copyButton = {
        dataset: {},
        disabled: false,
        innerHTML: "",
        addEventListener(type, listener) {
            const entries = listeners.get(`button:${type}`) || [];
            entries.push(listener);
            listeners.set(`button:${type}`, entries);
        },
        closest(selector) {
            return selector.includes("data-yts-native-header-copy") ? this : null;
        },
        getAttribute(name) {
            return buttonAttributes.get(name) || null;
        },
        setAttribute(name, value) {
            buttonAttributes.set(name, value);
        },
    };
    const host = {
        dataset: {},
        addEventListener(type, listener) {
            const entries = listeners.get(`host:${type}`) || [];
            entries.push(listener);
            listeners.set(`host:${type}`, entries);
        },
        querySelector(selector) {
            return selector.includes("data-yts-native-header-copy") ? copyButton : null;
        },
    };
    const header = {
        querySelector(selector) {
            return selector.includes("data-yts-native-header-action") ? host : null;
        },
    };
    const parentPanel = {
        contains(element) {
            return element === host;
        },
        querySelector(selector) {
            return selector.includes("ytd-engagement-panel-title-header-renderer") ? header : null;
        },
    };
    const state = {
        selectedSidebarTab: "summary",
        copyFeedback: { summary: false },
    };
    let copyCount = 0;
    const controller = createNativePanelController({
        document: {
            documentElement: { append() {} },
            getElementById: () => ({}),
            querySelectorAll(selector) {
                return selector.includes("data-yts-native-header-action") ? [host] : [];
            },
        },
        window: {},
        sidebarHostID: "test-host",
        getState: () => state,
        getExtensionTab: () => state.selectedSidebarTab || "timestamps",
        getPanelHost: () => null,
        querySelectorAllSafe: () => [],
        normalizeText: (value) => String(value || "").trim(),
        visibleText: () => "",
        copyButtonLabel: () => "Copy summary",
        hasCopyText: () => true,
        copyIcon: () => "copy icon",
        copyHeaderResult: () => { copyCount += 1; },
    });

    controller.syncHeaderCopyButton({ panel: parentPanel });
    assert.equal((listeners.get("host:click") || []).length, 1);
    assert.equal((listeners.get("button:click") || []).length, 1);

    const event = {
        target: copyButton,
        preventDefault() {},
        stopPropagation() {},
        stopImmediatePropagation() {},
    };
    listeners.get("host:click")[0](event);
    assert.equal(copyCount, 1);
});

test("copied chapters use the same attribution for all three sources", () => {
    const source = fs.readFileSync(path.resolve(
        __dirname,
        "../../YouTube Timestamps and Summaries Extension/Resources/content.js",
    ), "utf8");
    const state = { timestampsText: "00:00 Intro", summaryText: "Example summary" };
    const context = vm.createContext({ state, isTimestampTab: (kind) => kind === "timestamps" });
    vm.runInContext(source.slice(source.indexOf("function activeText("), source.indexOf("function hasCopyText(")), context);

    const attribution = "Timestamps created with Timestamps & Summaries for YT, a free Safari extension.";
    for (const timestampsSource of ["youtubeChapters", "sharedChapters", "generated"]) {
        state.timestampsSource = timestampsSource;
        assert.equal(context.copyText("timestamps"), `00:00 Intro\n\n${attribution}`);
    }
    assert.equal(context.copyText("summary"), "Example summary\n\nSummary created with Timestamps & Summaries for YT, a free Safari extension.");
});

test("native synchronization avoids unconditional control rewrites", () => {
    const nativePanelSource = fs.readFileSync(path.resolve(
        __dirname,
        "../../YouTube Timestamps and Summaries Extension/Resources/native-panel.js",
    ), "utf8");
    assert.match(nativePanelSource, /function setTextContentIfChanged\(/);
    assert.match(nativePanelSource, /button\.dataset\.ytsCopyIconState !== iconState/);
});

test("inactive native chips use one YouTube background layer", () => {
    const nativePanelSource = fs.readFileSync(path.resolve(
        __dirname,
        "../../YouTube Timestamps and Summaries Extension/Resources/native-panel.js",
    ), "utf8");

    assert.match(
        nativePanelSource,
        /\.yts-native-panel-tab\s*\{[\s\S]*?background: var\(--yt-spec-badge-chip-background, rgba\(0, 0, 0, 0\.05\)\);/,
    );
    assert.match(
        nativePanelSource,
        /NATIVE_PANEL_NATIVE_TAB_VISUALLY_INACTIVE_ATTRIBUTE\}\]\.ytChipBarViewModelChipWrapper,[\s\S]{0,400}background: transparent !important;/,
    );
    assert.match(
        nativePanelSource,
        /NATIVE_PANEL_NATIVE_TAB_VISUALLY_INACTIVE_ATTRIBUTE\}\] \.ytChipShapeChip \{\s*background: var\(--yt-spec-badge-chip-background, rgba\(0, 0, 0, 0\.05\)\) !important;/,
    );
    assert.doesNotMatch(nativePanelSource, /\[class\*='ytChipShapeChip'\]/);
});

test("busy tabs preserve the normal idle or selected palette", () => {
    const nativePanelSource = fs.readFileSync(path.resolve(
        __dirname,
        "../../YouTube Timestamps and Summaries Extension/Resources/native-panel.js",
    ), "utf8");
    const contentSource = fs.readFileSync(path.resolve(
        __dirname,
        "../../YouTube Timestamps and Summaries Extension/Resources/content.js",
    ), "utf8");

    assert.doesNotMatch(nativePanelSource, /\.yts-native-panel-tab\[aria-busy=/);
    assert.doesNotMatch(contentSource, /\.tab(?:\.active)?\[aria-busy=/);
    assert.match(contentSource, /--tab-background: var\(--yt-spec-badge-chip-background, #f2f2f2\)/);
    assert.match(contentSource, /--tab-selected-background: var\(--yt-spec-text-primary, #0f0f0f\)/);
    assert.match(contentSource, /background: var\(--tab-background\);/);
    assert.match(contentSource, /background: var\(--tab-selected-background\);/);
});

test("SPA tab injection is not blocked by transcript or generation startup", () => {
    const contentSource = fs.readFileSync(path.resolve(
        __dirname,
        "../../YouTube Timestamps and Summaries Extension/Resources/content.js",
    ), "utf8");

    assert.match(contentSource, /function autogenerateAnalysisInBackground\(\)/);
    assert.doesNotMatch(
        contentSource,
        /async function reconcilePanel\(\)[\s\S]{0,2600}await maybeAutogenerateAnalysis\(\)/,
    );
    assert.match(contentSource, /removePanel\(\{ preserveNativeControls: true \}\)/);
});

test("native panel mutations coalesce before reconciliation without observing the sidebar's own writes", () => {
    const source = fs.readFileSync(path.resolve(
        __dirname,
        "../../YouTube Timestamps and Summaries Extension/Resources/content.js",
    ), "utf8");
    const panelSelector = "ytd-engagement-panel-section-list-renderer";
    const frames = [];
    const panel = {
        matches: (selector) => selector === panelSelector,
        closest: (selector) => selector === panelSelector ? panel : null,
    };
    const header = { closest: (selector) => selector === panelSelector ? panel : null };
    const site = { querySelector: (selector) => selector === panelSelector ? panel : null };
    const nativeChip = {};
    const extensionControl = { matches: (selector) => selector.includes("[data-yts-native-header-action]") };
    const childList = (target, addedNodes = [], removedNodes = []) => ({
        type: "childList", target, addedNodes, removedNodes,
    });
    let deliver;
    let reconciliations = 0;
    const context = vm.createContext({
        nativePanelObserver: null,
        nativePanelRefreshFrame: null,
        panelHost: null,
        document: { documentElement: site },
        navigationTransition: { shouldHoldUI: () => false },
        isWatchPage: () => true,
        YouTubeTimestampsPageControls: pageControls,
        MutationObserver: class {
            constructor(callback) { deliver = callback; }
            observe() {}
        },
        requestAnimationFrame: (callback) => frames.push(callback),
        nativePanel: { syncTabs: () => assert.fail("mutation delivery must not write to the DOM") },
        ensurePanel() {
            reconciliations += 1;
            deliver([childList(header, [extensionControl])]);
        },
    });
    vm.runInContext(source.slice(
        source.indexOf("function isExtensionPanelMutationNode("),
        source.indexOf("function stopNativePanelObserver("),
    ), context);
    context.startNativePanelObserver();

    deliver([childList(site, [{}]), childList(header, [extensionControl])]);
    assert.equal(frames.length, 0);

    deliver([childList(header, [nativeChip, extensionControl])]);
    deliver([{ type: "attributes", target: panel }]);
    assert.equal(reconciliations, 0);
    assert.equal(frames.length, 1);
    frames.shift()();
    assert.equal(reconciliations, 1);
    assert.equal(frames.length, 0);

    deliver([childList(site, [], [panel])]);
    assert.equal(frames.length, 1);
});

test("Timeline stays hidden across native tab replacements and restores on cleanup", () => {
    const hiddenAttribute = "data-yts-native-owned-tab-hidden";
    function nativeTab(label, display = "") {
        const attributes = new Map();
        const container = {
            style: { display, removeProperty(name) { this[name] = ""; } },
            getAttribute: (name) => attributes.get(name) ?? null,
            hasAttribute: (name) => attributes.has(name),
            setAttribute: (name, value) => attributes.set(name, value),
            removeAttribute: (name) => attributes.delete(name),
        };
        return { ...button(label), container, closest: () => container };
    }
    let tabs = [nativeTab("Transcript"), nativeTab("Timeline", "inline-flex")];
    const allContainers = tabs.map((tab) => tab.container);
    const row = {
        querySelectorAll: () => tabs,
        contains: (element) => tabs.some((tab) => tab.container === element),
    };
    const document = {
        querySelectorAll: (selector) => selector === `[${hiddenAttribute}]`
            ? allContainers.filter((container) => container.hasAttribute(hiddenAttribute))
            : [],
    };
    const controller = controllerFor([], {}, { document });
    const originalTimeline = tabs[1];

    for (const replacementLabel of [null, "Zeitachse", "Časová os"]) {
        if (replacementLabel) {
            tabs = [tabs[0], nativeTab(replacementLabel)];
            allContainers.push(tabs[1].container);
        }
        controller.syncNativeOwnedTabVisibility({ tabList: row });
        controller.cleanupTabs(row);
        assert.equal(tabs[1].container.style.display, "none");
        controller.syncNativeOwnedTabVisibility({ tabList: row });
        assert.equal(tabs[1].container.style.display, "none");
        assert.equal(tabs[1].container.hasAttribute(hiddenAttribute), true);
        assert.equal(tabs[0].container.style.display, "");
        assert.equal(tabs[0].container.hasAttribute(hiddenAttribute), false);
    }

    controller.cleanupTabs();
    assert.equal(originalTimeline.container.style.display, "inline-flex");
    assert.equal(tabs[1].container.style.display, "");
    assert.equal(allContainers.some((container) => container.hasAttribute(hiddenAttribute)), false);
});

for (const { label, kind } of [
    { label: "Transcript", kind: "transcript" },
    { label: "Timeline", kind: "timeline" },
]) test(`native ${label} selection survives repeated extension-tab round trips`, () => {
    const nativePanelSource = fs.readFileSync(path.resolve(
        __dirname,
        "../../YouTube Timestamps and Summaries Extension/Resources/native-panel.js",
    ), "utf8");
    const attributes = new Map([
        ["aria-selected", "true"],
    ]);
    const containerAttributes = new Map([
        ["aria-selected", "true"],
    ]);
    const chipClasses = new Set(["ytChipShapeChip", "ytChipShapeSelected", "ytChipShapeActive"]);
    const container = {
        getAttribute: (name) => containerAttributes.get(name) || null,
        hasAttribute: (name) => containerAttributes.has(name),
        setAttribute: (name, value) => containerAttributes.set(name, value),
        toggleAttribute(name, force) {
            if (force) containerAttributes.set(name, "");
            else containerAttributes.delete(name);
        },
    };
    const nativeButton = {
        closest: () => container,
        getAttribute: (name) => attributes.get(name) || null,
        hasAttribute: (name) => name === "data-yts-native-tab" ? false : attributes.has(name),
        setAttribute: (name, value) => attributes.set(name, value),
    };
    const state = { selectedSidebarTab: "timestamps" };
    const controller = createNativePanelController({
        document: {},
        window: {},
        sidebarHostID: "test-host",
        getState: () => state,
        getExtensionTab: () => state.selectedSidebarTab || "timestamps",
        getPanelHost: () => null,
        querySelectorAllSafe: () => [nativeButton],
        normalizeText: (value) => String(value || "").trim(),
        visibleText: () => label,
    });

    for (let cycle = 0; cycle < 3; cycle += 1) {
        state.selectedSidebarTab = cycle % 2 === 0 ? "timestamps" : "summary";
        controller.syncNativeOwnedTabSelectionAppearance({ tabList: {} });
        assert.equal(attributes.get("aria-selected"), "false");
        assert.equal(containerAttributes.get("aria-selected"), "false");
        assert.equal(containerAttributes.has("data-yts-native-owned-tab-visually-inactive"), true);
        assert.equal(chipClasses.has("ytChipShapeSelected"), true);
        assert.equal(chipClasses.has("ytChipShapeActive"), true);
        assert.equal(chipClasses.has("ytChipShapeInactive"), false);

        state.selectedSidebarTab = kind;
        controller.syncNativeOwnedTabSelectionAppearance({ tabList: {} });
        assert.equal(containerAttributes.has("data-yts-native-owned-tab-visually-inactive"), false);
        assert.equal(attributes.get("aria-selected"), "true");
        assert.equal(containerAttributes.get("aria-selected"), "true");
        assert.equal(chipClasses.has("ytChipShapeSelected"), true);
        assert.equal(chipClasses.has("ytChipShapeActive"), true);
        assert.equal(chipClasses.has("ytChipShapeInactive"), false);
    }

    assert.match(nativePanelSource, /VISUALLY_INACTIVE_ATTRIBUTE\}\] \.ytChipShapeChip/);
    assert.doesNotMatch(nativePanelSource, /chip\.classList\.(?:add|remove|toggle)/);
});
