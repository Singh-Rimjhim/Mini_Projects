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
        document.addEventListener("vintage:data-changed", syncDiaryPageFavButton);
        syncDiaryPageFavButton();
    }

    const api = {
        collectFavorites,
        filterFavoritesByType,
        toggleDiaryFavorite,
        toggleMemoryFavorite,
        init
    };

    root.VintageDiary = root.VintageDiary || {};
    root.VintageDiary.favorites = api;

    if (typeof module !== "undefined" && module.exports) {
        module.exports = api;
    }
})(typeof window !== "undefined" ? window : globalThis);
