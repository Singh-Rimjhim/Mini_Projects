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

    function collectFavorites(diaryPages, scrapbookMemories) {
        const storage = getStorage();
        const items = [];

        (diaryPages || []).forEach((page) => {
            if (!page || !page.favorite) return;
            const snippet = String(page.entry || "").replace(/\s+/g, " ").trim();
            items.push({
                key: `diary:${page.id}`,
                type: "diary",
                id: page.id,
                title: page.heading && page.heading.trim() ? page.heading.trim() : "Untitled Entry",
                preview: snippet ? (snippet.length > 140 ? `${snippet.slice(0, 140).trim()}...` : snippet) : "No content written yet...",
                dateLabel: page.date || storage.formatDisplayDate(page.isoDate),
                isoDate: page.isoDate || "",
                tags: Array.isArray(page.tags) ? page.tags.slice() : [],
                imageData: null
            });
        });

        (scrapbookMemories || []).forEach((mem) => {
            if (!mem || !mem.favorite) return;
            items.push({
                key: `scrapbook:${mem.id}`,
                type: "scrapbook",
                id: mem.id,
                title: mem.caption && mem.caption.trim() ? mem.caption.trim() : "Untitled Memory",
                preview: "",
                dateLabel: storage.formatDisplayDate(mem.date),
                isoDate: mem.date || "",
                tags: [],
                imageData: mem.imageData || ""
            });
        });

        items.sort((a, b) => (b.isoDate || "").localeCompare(a.isoDate || ""));
        return items;
    }

    function filterFavoritesByType(items, filterType) {
        const list = items || [];
        if (!filterType || filterType === "all") {
            return list.slice();
        }
        return list.filter((item) => item.type === filterType);
    }

    function toggleDiaryFavorite(id) {
        const app = root.VintageDiary && root.VintageDiary.diaryApp;
        if (!app) return false;
        const target = app.getPages().find((p) => p.id === id);
        if (!target) return false;
        const nextVal = !target.favorite;
        const ok = app.updateEntryFavorite(id, nextVal);
        if (ok) {
            getStorage().showToast(nextVal ? "Entry bookmarked to Favorites." : "Removed from Favorites.", "info");
        }
        return ok;
    }

    function toggleMemoryFavorite(id) {
        const scrapbook = root.VintageDiary && root.VintageDiary.scrapbook;
        if (!scrapbook) return false;
        const target = scrapbook.getMemories().find((m) => m.id === id);
        if (!target) return false;
        const nextVal = !target.favorite;
        const res = scrapbook.updateMemoryFavorite(id, nextVal);
        if (res && res.ok) {
            getStorage().showToast(nextVal ? "Memory added to Favorites." : "Removed from Favorites.", "info");
            if (typeof document !== "undefined") {
                document.dispatchEvent(new CustomEvent("vintage:data-changed", { detail: { source: "scrapbook" } }));
            }
            return true;
        }
        return false;
    }

    function syncDiaryPageFavButton() {
        if (typeof document === "undefined") return;
        const btn = document.getElementById("favoritePageBtn");
        const app = root.VintageDiary && root.VintageDiary.diaryApp;
        if (!btn || !app) return;
        const current = app.getCurrentPage();
        const isFav = Boolean(current && current.favorite);
        btn.classList.toggle("is-favorite", isFav);
        btn.textContent = isFav ? "★ Bookmarked" : "☆ Bookmark";
        btn.setAttribute("aria-pressed", isFav ? "true" : "false");
    }

    const state = {
        filterType: "all",
        initialized: false
    };

    function getAllFavoriteItems() {
        const diaryApp = root.VintageDiary && root.VintageDiary.diaryApp;
        const scrapbook = root.VintageDiary && root.VintageDiary.scrapbook;
        const pages = diaryApp ? diaryApp.getPages() : [];
        const memories = scrapbook ? scrapbook.getMemories() : [];
        return collectFavorites(pages, memories);
    }

    function renderFilters(allItems) {
        if (typeof document === "undefined") return;
        const host = document.getElementById("favoritesFilterHost");
        if (!host) return;
        const items = allItems || getAllFavoriteItems();
        const diaryCount = items.filter((i) => i.type === "diary").length;
        const scrapbookCount = items.filter((i) => i.type === "scrapbook").length;

        const buttons = [
            { key: "all", label: `All (${items.length})` },
            { key: "diary", label: `Diary Entries (${diaryCount})` },
            { key: "scrapbook", label: `Scrapbook (${scrapbookCount})` }
        ];

        host.innerHTML = buttons.map((b) => {
            const active = state.filterType === b.key;
            return `<button type="button" class="filter-chip ${active ? "active" : ""}" data-fav-filter="${b.key}" aria-pressed="${active ? "true" : "false"}">${b.label}</button>`;
        }).join("");

        host.querySelectorAll("[data-fav-filter]").forEach((btn) => {
            btn.addEventListener("click", () => {
                state.filterType = btn.dataset.favFilter;
                renderFavorites();
            });
        });
    }

    function renderFavorites() {
        if (typeof document === "undefined") return;
        const host = document.getElementById("favoritesListHost");
        const countEl = document.getElementById("favoritesCount");
        if (!host) return;
        const storage = getStorage();
        const allItems = getAllFavoriteItems();
        renderFilters(allItems);
        const items = filterFavoritesByType(allItems, state.filterType);

        if (countEl) {
            const total = allItems.length;
            countEl.textContent = total === 1 ? "1 favorite saved" : `${total} favorites saved`;
        }

        if (allItems.length === 0) {
            host.innerHTML = `<p class="scrapbook-empty">Bookmark a diary entry or favorite a scrapbook photo to gather your treasured keepsakes here.</p>`;
            return;
        }

        if (items.length === 0) {
            host.innerHTML = `<p class="scrapbook-empty">No favorites match the selected filter.</p>`;
            return;
        }

        host.innerHTML = `
            <div class="favorites-grid">
                ${items.map((item) => {
                    const safeId = storage.escapeHTML(item.id);
                    const safeTitle = storage.escapeHTML(item.title);
                    const safeDate = storage.escapeHTML(item.dateLabel);
                    if (item.type === "scrapbook") {
                        const safeSrc = item.imageData && item.imageData.startsWith("data:image/") ? item.imageData : "";
                        return `
                            <article class="favorite-card favorite-scrapbook" data-fav-key="${storage.escapeHTML(item.key)}">
                                <span class="fav-type-badge badge-scrapbook">Scrapbook Memory</span>
                                <div class="polaroid-photo-frame favorite-thumb">
                                    <img src="${safeSrc}" alt="${safeTitle}" loading="lazy">
                                </div>
                                <h3 class="favorite-card-title">${safeTitle}</h3>
                                <p class="favorite-card-date">${safeDate}</p>
                                <div class="favorite-card-actions">
                                    <button type="button" class="btn-primary btn-sm" data-action="fav-open-scrapbook" data-id="${safeId}">View in Scrapbook</button>
                                    <button type="button" class="btn-secondary btn-sm" data-action="fav-remove-scrapbook" data-id="${safeId}" title="Remove from favorites without deleting the photo">Remove</button>
                                </div>
                            </article>
                        `;
                    }
                    const tagsHtml = item.tags.length > 0
                        ? `<div class="entry-tags-row">${item.tags.map((t) => `<span class="tag-pill">${storage.escapeHTML(t)}</span>`).join("")}</div>`
                        : "";
                    return `
                        <article class="favorite-card favorite-diary" data-fav-key="${storage.escapeHTML(item.key)}">
                            <span class="fav-type-badge badge-diary">Diary Entry</span>
                            <h3 class="favorite-card-title">${safeTitle}</h3>
                            <p class="favorite-card-date">${safeDate}</p>
                            <p class="favorite-card-preview">${storage.escapeHTML(item.preview)}</p>
                            ${tagsHtml}
                            <div class="favorite-card-actions">
                                <button type="button" class="btn-primary btn-sm" data-action="fav-open-diary" data-id="${safeId}">Open Entry</button>
                                <button type="button" class="btn-secondary btn-sm" data-action="fav-remove-diary" data-id="${safeId}" title="Remove bookmark without deleting the entry">Remove</button>
                            </div>
                        </article>
                    `;
                }).join("")}
            </div>
        `;
        bindFavoriteCardActions(host);
    }

    function bindFavoriteCardActions(host) {
        const diaryApp = root.VintageDiary && root.VintageDiary.diaryApp;
        const scrapbook = root.VintageDiary && root.VintageDiary.scrapbook;
        const storage = getStorage();

        host.querySelectorAll("[data-action='fav-open-diary']").forEach((btn) => {
            btn.addEventListener("click", () => {
                if (diaryApp && !diaryApp.openEntryById(btn.dataset.id)) {
                    storage.showToast("Could not find that diary entry.", "error");
                }
            });
        });

        host.querySelectorAll("[data-action='fav-open-scrapbook']").forEach((btn) => {
            btn.addEventListener("click", () => {
                if (diaryApp) {
                    diaryApp.navigateTo("scrapbook");
                }
            });
        });

        host.querySelectorAll("[data-action='fav-remove-diary']").forEach((btn) => {
            btn.addEventListener("click", () => {
                if (!diaryApp) return;
                // Only clear favorite flag; original diary entry stays intact
                const ok = diaryApp.updateEntryFavorite(btn.dataset.id, false);
                if (ok) {
                    storage.showToast("Removed from Favorites. Original entry is preserved.", "info");
                }
            });
        });

        host.querySelectorAll("[data-action='fav-remove-scrapbook']").forEach((btn) => {
            btn.addEventListener("click", () => {
                if (!scrapbook) return;
                // Only clear favorite flag; original scrapbook memory stays intact
                const res = scrapbook.updateMemoryFavorite(btn.dataset.id, false);
                if (res && res.ok) {
                    storage.showToast("Removed from Favorites. Original memory is preserved.", "info");
                    renderFavorites();
                }
            });
        });
    }

    function init() {
        if (typeof document === "undefined" || state.initialized) {
            return;
        }
        state.initialized = true;
        const favBtn = document.getElementById("favoritePageBtn");
        if (favBtn) {
            favBtn.addEventListener("click", () => {
                const app = root.VintageDiary && root.VintageDiary.diaryApp;
                const current = app && app.getCurrentPage();
                if (!current) return;
                toggleDiaryFavorite(current.id);
                syncDiaryPageFavButton();
            });
        }
        document.addEventListener("vintage:page-displayed", syncDiaryPageFavButton);
        document.addEventListener("vintage:data-changed", (event) => {
            syncDiaryPageFavButton();
            renderFavorites();
            if (event.detail && event.detail.source === "scrapbook" && root.VintageDiary && root.VintageDiary.scrapbook) {
                // Keep scrapbook cards synchronized if toggled from Favorites
                root.VintageDiary.scrapbook.renderGallery();
            }
        });
        document.addEventListener("vintage:view-changed", (event) => {
            if (event.detail && event.detail.view === "favorites") {
                renderFavorites();
            }
        });
        syncDiaryPageFavButton();
        renderFavorites();
    }

    const api = {
        collectFavorites,
        filterFavoritesByType,
        toggleDiaryFavorite,
        toggleMemoryFavorite,
        renderFavorites,
        init
    };

    root.VintageDiary = root.VintageDiary || {};
    root.VintageDiary.favorites = api;

    if (typeof module !== "undefined" && module.exports) {
        module.exports = api;
    }
})(typeof window !== "undefined" ? window : globalThis);
