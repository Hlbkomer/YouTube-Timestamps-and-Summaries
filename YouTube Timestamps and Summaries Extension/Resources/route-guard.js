const {
    getNavigationURL,
    isVideoURL,
} = globalThis.YouTubeTimestampsHelpers;
const VIDEO_URL_CHECK_INTERVAL_MS = 250;
let lastObservedURL = window.location.href;
let fullNavigationURL = "";

// This lightweight guard is the only script that should run on non-video
// YouTube pages. It turns watch/live SPA navigations into full navigations so
// Safari injects content.js only on supported video pages, while Shorts and
// feeds stay untouched.
function isLeftClick(event) {
    return event.button === 0 && !event.defaultPrevented;
}

function hasModifierKey(event) {
    return event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
}

function navigate(url) {
    const destination = new URL(url, window.location.origin).href;
    window.location.assign(destination);
    fullNavigationURL = destination;
}

function reloadCurrentVideoPage() {
    const currentURL = window.location.href;
    if (currentURL === fullNavigationURL || !isVideoURL(currentURL)) {
        return false;
    }

    fullNavigationURL = currentURL;
    window.location.reload();
    return true;
}

function checkForVideoURLChange() {
    const currentURL = window.location.href;
    if (currentURL === lastObservedURL) {
        return;
    }

    lastObservedURL = currentURL;
    reloadCurrentVideoPage();
}

document.addEventListener("click", (event) => {
    if (!isLeftClick(event) || hasModifierKey(event)) {
        return;
    }

    const anchor = event.target instanceof Element ? event.target.closest("a[href]") : null;
    if (!anchor) {
        return;
    }

    const target = anchor.getAttribute("target");
    if (target && target !== "_self") {
        return;
    }

    const href = anchor.href || "";
    if (!isVideoURL(href)) {
        return;
    }

    event.preventDefault();
    event.stopPropagation();
    navigate(href);
}, true);

document.addEventListener("keydown", (event) => {
    if (event.defaultPrevented || event.key !== "Enter" || hasModifierKey(event)) {
        return;
    }

    const activeElement = document.activeElement instanceof Element ? document.activeElement.closest("a[href]") : null;
    if (!activeElement) {
        return;
    }

    const href = activeElement.href || "";
    if (!isVideoURL(href)) {
        return;
    }

    event.preventDefault();
    event.stopPropagation();
    navigate(href);
}, true);

document.addEventListener("yt-navigate-start", (event) => {
    const nextURL = getNavigationURL(event, window.location.origin);
    // The click may already have handed this destination to Safari.
    if (nextURL === fullNavigationURL || !isVideoURL(nextURL)) {
        return;
    }

    navigate(nextURL);
});

document.addEventListener("yt-navigate-finish", () => {
    reloadCurrentVideoPage();
});

window.addEventListener("popstate", () => {
    reloadCurrentVideoPage();
});

window.addEventListener("pageshow", (event) => {
    if (event.persisted) {
        fullNavigationURL = "";
        lastObservedURL = window.location.href;
    }
});

window.setInterval(checkForVideoURLChange, VIDEO_URL_CHECK_INTERVAL_MS);
