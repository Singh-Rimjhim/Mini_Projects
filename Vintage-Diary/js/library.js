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

    function filterAndSortEntries(entries, options) {
        const opts = options || {};
        const query = String(opts.query || "").trim().toLowerCase();
        let results = (entries || []).slice();

        if (query) {
            results = results.filter((item) => {
                const title = String(item.heading || "").toLowerCase();
                const body = String(item.entry || "").toLowerCase();
                const tags = Array.isArray(item.tags) ? item.tags.join(" ").toLowerCase() : "";
                return title.includes(query) || body.includes(query) || tags.includes(query);
            });
        }

        if (opts.dateFrom) {
            results = results.filter((item) => (item.isoDate || "") >= opts.dateFrom);
        }
        if (opts.dateTo) {
            results = results.filter((item) => (item.isoDate || "") <= opts.dateTo);
        }
        if (opts.selectedTag) {
            const targetTag = String(opts.selectedTag).toLowerCase();
            results = results.filter((item) =>
                Array.isArray(item.tags) && item.tags.some((t) => String(t).toLowerCase() === targetTag)
            );
        }

        const sortBy = opts.sortBy || "newest";
        results.sort((a, b) => {
            if (sortBy === "oldest") {
                return (a.isoDate || "").localeCompare(b.isoDate || "") || (a.updatedAt || "").localeCompare(b.updatedAt || "");
            }
            if (sortBy === "title") {
                const ta = (a.heading || "Untitled Entry").toLowerCase();
                const tb = (b.heading || "Untitled Entry").toLowerCase();
                return ta.localeCompare(tb);
            }
            // newest first
            return (b.isoDate || "").localeCompare(a.isoDate || "") || (b.updatedAt || "").localeCompare(a.updatedAt || "");
        });

        return results;
    }

    function renderControls() {
        if (typeof document === "undefined") return;
        const host = document.getElementById("libraryControlsHost");
        if (!host) return;
        const storage = getStorage();

        host.innerHTML = `
            <div class="library-controls">
                <div class="library-search-row">
                    <input
                        type="search"
                        id="librarySearchInput"
                        placeholder="Search by title, content, or tag..."
                        value="${storage.escapeHTML(state.query)}"
                        aria-label="Search diary entries"
                    >
                    <button type="button" id="libraryClearSearch" class="btn-secondary btn-sm">Clear</button>
                    <button type="button" id="libraryNewEntry" class="btn-primary btn-sm">+ New Entry</button>
                </div>
                <div id="libraryFiltersExtra" class="library-filters-extra">
                    <label class="inline-field">
                        <span>Sort</span>
                        <select id="librarySortSelect" aria-label="Sort diary entries">
                            <option value="newest" ${state.sortBy === "newest" ? "selected" : ""}>Newest first</option>
                            <option value="oldest" ${state.sortBy === "oldest" ? "selected" : ""}>Oldest first</option>
                            <option value="title" ${state.sortBy === "title" ? "selected" : ""}>Title A–Z</option>
                        </select>
                    </label>
                    <label class="inline-field">
                        <span>From</span>
                        <input type="date" id="libraryDateFrom" value="${storage.escapeHTML(state.dateFrom)}" aria-label="Filter from date">
                    </label>
                    <label class="inline-field">
                        <span>To</span>
                        <input type="date" id="libraryDateTo" value="${storage.escapeHTML(state.dateTo)}" aria-label="Filter to date">
                    </label>
                    <button type="button" id="libraryResetFilters" class="btn-secondary btn-sm">Reset Filters</button>
                </div>
                <div id="libraryTagFilterHost" class="library-tag-filter-host"></div>
            </div>
        `;

        const searchInput = document.getElementById("librarySearchInput");
        if (searchInput) {
            searchInput.addEventListener("input", () => {
                state.query = searchInput.value;
                renderList();
            });
        }
        const clearBtn = document.getElementById("libraryClearSearch");
        if (clearBtn) {
            clearBtn.addEventListener("click", () => {
                state.query = "";
                if (searchInput) searchInput.value = "";
                renderList();
            });
        }
        const newEntryBtn = document.getElementById("libraryNewEntry");
        if (newEntryBtn) {
            newEntryBtn.addEventListener("click", () => {
                const app = getDiaryApp();
                if (app) app.createNewPage();
            });
        }
        const sortSelect = document.getElementById("librarySortSelect");
        if (sortSelect) {
            sortSelect.addEventListener("change", () => {
                state.sortBy = sortSelect.value;
                renderList();
            });
        }
        const fromInput = document.getElementById("libraryDateFrom");
        if (fromInput) {
            fromInput.addEventListener("change", () => {
                state.dateFrom = fromInput.value;
                renderList();
            });
        }
        const toInput = document.getElementById("libraryDateTo");
        if (toInput) {
            toInput.addEventListener("change", () => {
                state.dateTo = toInput.value;
                renderList();
            });
        }
        const resetBtn = document.getElementById("libraryResetFilters");
        if (resetBtn) {
            resetBtn.addEventListener("click", () => {
                state.query = "";
                state.sortBy = "newest";
                state.dateFrom = "";
                state.dateTo = "";
                state.selectedTag = "";
                refresh();
            });
        }
    }

    function renderList() {
        if (typeof document === "undefined") return;
        const host = document.getElementById("libraryListHost");
        const countEl = document.getElementById("libraryCount");
        if (!host) return;
        const storage = getStorage();
        const allEntries = getEntries();
        const entries = filterAndSortEntries(allEntries, {
            query: state.query,
            sortBy: state.sortBy,
            dateFrom: state.dateFrom,
            dateTo: state.dateTo,
            selectedTag: state.selectedTag
        });

        if (countEl) {
            const total = allEntries.length;
            const shown = entries.length;
            if (shown === total) {
                countEl.textContent = total === 1 ? "1 saved entry" : `${total} saved entries`;
            } else {
                countEl.textContent = `Showing ${shown} of ${total} entries`;
            }
        }

        if (allEntries.length === 0) {
            host.innerHTML = `<p class="scrapbook-empty">Your diary pages will appear here once you write your first entry.</p>`;
            return;
        }

        if (entries.length === 0) {
            host.innerHTML = `<p class="scrapbook-empty">No diary entries match your search or filters.</p>`;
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
                            <div class="library-card-actions">
                                <button type="button" class="btn-primary btn-sm" data-action="open-entry" data-id="${safeId}">Open &amp; Edit</button>
                                <div class="library-card-icon-actions">
                                    <button type="button" class="icon-btn fav-icon-btn ${item.favorite ? "is-favorite" : ""}" data-action="toggle-fav-entry" data-id="${safeId}" aria-label="${item.favorite ? "Remove diary bookmark" : "Bookmark diary entry"}" aria-pressed="${item.favorite ? "true" : "false"}" title="${item.favorite ? "Remove bookmark" : "Bookmark"}">${item.favorite ? "★" : "☆"}</button>
                                    <button type="button" class="icon-btn icon-btn-danger" data-action="delete-entry" data-id="${safeId}" aria-label="Delete diary entry" title="Delete">🗑</button>
                                </div>
                            </div>
                        </article>
                    `;
                }).join("")}
            </div>
        `;
        bindCardActions(host);
    }

    function bindCardActions(host) {
        const storage = getStorage();
        const app = getDiaryApp();
        if (!app) return;

        host.querySelectorAll("[data-action='open-entry']").forEach((btn) => {
            btn.addEventListener("click", () => {
                const opened = app.openEntryById(btn.dataset.id);
                if (!opened) {
                    storage.showToast("Could not find that diary entry.", "error");
                }
            });
        });

        host.querySelectorAll("[data-action='toggle-fav-entry']").forEach((btn) => {
            btn.addEventListener("click", () => {
                if (root.VintageDiary && root.VintageDiary.favorites) {
                    root.VintageDiary.favorites.toggleDiaryFavorite(btn.dataset.id);
                    renderList();
                }
            });
        });

        host.querySelectorAll("[data-action='delete-entry']").forEach((btn) => {
            btn.addEventListener("click", () => {
                if (typeof confirm === "function" && !confirm("Delete this diary entry permanently?")) {
                    return;
                }
                const deleted = app.deleteEntryById(btn.dataset.id);
                if (!deleted) {
                    storage.showToast("Could not delete that diary entry.", "error");
                    return;
                }
                storage.showToast("Diary entry deleted.", "info");
                renderTagFilters();
                renderList();
            });
        });
    }

    function renderTagFilters() {
        if (typeof document === "undefined") return;
        const host = document.getElementById("libraryTagFilterHost");
        if (!host) return;
        const storage = getStorage();
        const tags = extractAllTags(getEntries());
        if (tags.length === 0) {
            host.innerHTML = `<span class="tags-empty-hint">Tip: Add tags on any diary page to categorize entries here.</span>`;
            return;
        }
        host.innerHTML = `
            <button type="button" class="filter-chip ${!state.selectedTag ? "active" : ""}" data-filter-tag="">All Tags</button>
            ${tags.map((tag) => {
                const safe = storage.escapeHTML(tag);
                const active = state.selectedTag === tag;
                return `<button type="button" class="filter-chip ${active ? "active" : ""}" data-filter-tag="${safe}">#${safe}</button>`;
            }).join("")}
        `;
        host.querySelectorAll("[data-filter-tag]").forEach((btn) => {
            btn.addEventListener("click", () => {
                state.selectedTag = btn.dataset.filterTag;
                renderTagFilters();
                renderList();
            });
        });
    }

    function refresh() {
        renderControls();
        renderTagFilters();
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
        renderControls();
        renderTagFilters();
        renderList();
        document.addEventListener("vintage:data-changed", (event) => {
            if (!event.detail || event.detail.source === "diary") {
                renderTagFilters();
                renderList();
            }
        });
        document.addEventListener("vintage:view-changed", (event) => {
            if (event.detail && event.detail.view === "library") {
                renderTagFilters();
                renderList();
            }
        });
    }

    const api = {
        getWordCount,
        getPreviewText,
        extractAllTags,
        filterAndSortEntries,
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
