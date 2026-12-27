(function (root) {
    "use strict";

    function getStorage() {
        if (root.VintageDiary && root.VintageDiary.storage) {
            return root.VintageDiary.storage;
        }
        if (typeof require === "function") {
            return require("./storage.js");
        }
        throw new Error("VintageDiary storage module is required.");
    }

    function getDiaryApp() {
        return (root.VintageDiary && root.VintageDiary.diaryApp) || null;
    }

    function getWordCount(text) {
        const clean = String(text || "").trim();
        if (!clean) return 0;
        return clean.split(/\s+/).length;
    }

    function getPreviewText(text, maxLength) {
        const limit = maxLength || 140;
        const clean = String(text || "").replace(/\s+/g, " ").trim();
        if (!clean) return "No content written yet...";
        if (clean.length <= limit) return clean;
        return `${clean.slice(0, limit).trim()}...`;
    }

    function extractAllTags(pages) {
        const set = new Set();
        (pages || []).forEach((p) => {
            if (Array.isArray(p.tags)) {
                p.tags.forEach((tag) => {
                    const clean = String(tag).trim();
                    if (clean) set.add(clean);
                });
            }
        });
        return Array.from(set).sort((a, b) => a.localeCompare(b));
    }

    const state = {
        query: "",
        sortBy: "newest",
        dateFrom: "",
        dateTo: "",
        selectedTag: "",
        initialized: false
    };

    function getEntries() {
        const app = getDiaryApp();
        return app ? app.getPages() : [];
    }

    function renderList() {
        if (typeof document === "undefined") return;
        const host = document.getElementById("libraryListHost");
        const countEl = document.getElementById("libraryCount");
        if (!host) return;
        const storage = getStorage();
        const entries = getEntries();

        if (countEl) {
            const total = entries.length;
            countEl.textContent = total === 1 ? "1 saved entry" : `${total} saved entries`;
        }

        if (entries.length === 0) {
            host.innerHTML = `<p class="scrapbook-empty">Your diary pages will appear here once you write your first entry.</p>`;
            return;
        }

        host.innerHTML = `
            <div class="library-grid">
                ${entries.map((item) => {
                    const safeId = storage.escapeHTML(item.id);
                    const safeTitle = storage.escapeHTML(item.heading && item.heading.trim() ? item.heading.trim() : "Untitled Entry");
                    const safeDate = storage.escapeHTML(item.date || storage.formatDisplayDate(item.isoDate));
                    const safePreview = storage.escapeHTML(getPreviewText(item.entry, 150));
                    const words = getWordCount(item.entry);
                    const tagHtml = Array.isArray(item.tags) && item.tags.length > 0
                        ? `<div class="entry-tags-row">${item.tags.map((t) => `<span class="tag-pill">${storage.escapeHTML(t)}</span>`).join("")}</div>`
                        : "";
                    return `
                        <article class="library-card" data-entry-id="${safeId}">
                            <div class="library-card-top">
                                <span class="library-card-date">${safeDate}</span>
                                <span class="library-word-count">${words} ${words === 1 ? "word" : "words"}</span>
                            </div>
                            <h3 class="library-card-title">${safeTitle}</h3>
                            <p class="library-card-preview">${safePreview}</p>
                            ${tagHtml}
                            <div class="library-card-actions"></div>
                        </article>
                    `;
                }).join("")}
            </div>
        `;
    }

    function refresh() {
        renderList();
    }

    function init() {
        if (typeof document === "undefined" || state.initialized) {
            return;
        }
        if (!document.getElementById("libraryListHost")) {
            return;
        }
        state.initialized = true;
        refresh();
        document.addEventListener("vintage:data-changed", (event) => {
            if (!event.detail || event.detail.source === "diary") {
                refresh();
            }
        });
        document.addEventListener("vintage:view-changed", (event) => {
            if (event.detail && event.detail.view === "library") {
                refresh();
            }
        });
    }

    const api = {
        getWordCount,
        getPreviewText,
        extractAllTags,
        renderList,
        refresh,
        init
    };

    root.VintageDiary = root.VintageDiary || {};
    root.VintageDiary.library = api;

    if (typeof module !== "undefined" && module.exports) {
        module.exports = api;
    }
})(typeof window !== "undefined" ? window : globalThis);
