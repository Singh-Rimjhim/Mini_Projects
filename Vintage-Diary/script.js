const cover = document.getElementById("cover");
const diary = document.getElementById("diary");
const openDiary = document.getElementById("openDiary");
const heading = document.getElementById("heading");
const entry = document.getElementById("entry");
const date = document.getElementById("date");
const pageNumber = document.getElementById("pageNumber");
const previous = document.getElementById("previous");
const next = document.getElementById("next");
const newPage = document.getElementById("newPage");
const savePage = document.getElementById("savePage");
const deletePage = document.getElementById("deletePage");
const page = document.getElementById("page");
const storageApi = window.VintageDiary.storage;
/*DATA*/
function normalizeDiaryPage(raw) {
    const safeHeading = raw && typeof raw.heading === "string" ? raw.heading : "";
    const safeEntry = raw && typeof raw.entry === "string" ? raw.entry : "";
    const safeDate = raw && typeof raw.date === "string" && raw.date ? raw.date : getDate();
    const safeIso = raw && /^\d{4}-\d{2}-\d{2}$/.test(raw.isoDate || "")
        ? raw.isoDate
        : storageApi.parseDateToISO(safeDate);
    const safeTags = raw && Array.isArray(raw.tags)
        ? Array.from(new Set(raw.tags.map((t) => String(t).trim()).filter(Boolean)))
        : [];
    return {
        id: raw && raw.id ? String(raw.id) : storageApi.generateId("entry"),
        heading: safeHeading,
        entry: safeEntry,
        date: safeDate,
        isoDate: safeIso,
        tags: safeTags,
        favorite: Boolean(raw && raw.favorite),
        updatedAt: raw && raw.updatedAt ? raw.updatedAt : new Date().toISOString()
    };
}

function createBlankPage() {
    const now = new Date();
    return normalizeDiaryPage({
        id: storageApi.generateId("entry"),
        heading: "",
        entry: "",
        date: getDate(now),
        isoDate: storageApi.getTodayISO(now),
        tags: [],
        favorite: false,
        updatedAt: now.toISOString()
    });
}

function loadDiaryPages() {
    const res = storageApi.readJSON("diaryPages", []);
    if (!res.ok) {
        storageApi.showToast(res.error, "error");
        return [];
    }
    return Array.isArray(res.value) ? res.value.map(normalizeDiaryPage) : [];
}

function persistDiaryPages() {
    const res = storageApi.writeJSON("diaryPages", pages);
    if (!res.ok) {
        storageApi.showToast(res.error, "error");
    }
    return res;
}

let pages = loadDiaryPages();
let currentPage = 0;
const appNav = document.getElementById("appNav");
const ambientPlayerEl = document.getElementById("ambientPlayer");
/*  OPEN DIARY */
openDiary.addEventListener("click", () => {
    cover.classList.add("open");
    setTimeout(() => {
        if (appNav) {
            appNav.classList.remove("hidden");
        }
        if (ambientPlayerEl) {
            ambientPlayerEl.classList.remove("hidden");
        }
        navigateTo("diary");
    }, 700);
});
/*CREATE FIRST PAGE*/
if (pages.length === 0) {
    pages.push(createBlankPage());
} else {
    persistDiaryPages();
}
/*DATE*/
function getDate(dateObj) {
    const now = dateObj ? new Date(dateObj) : new Date();
    return now.toLocaleDateString(
        "en-IN",
        {
            day: "numeric",
            month: "long",
            year: "numeric"
        }
    );
}
const diaryTagsList = document.getElementById("diaryTagsList");
const diaryTagInput = document.getElementById("diaryTagInput");

function renderCurrentPageTags() {
    if (!diaryTagsList || !pages[currentPage]) return;
    const tags = Array.isArray(pages[currentPage].tags) ? pages[currentPage].tags : [];
    diaryTagsList.innerHTML = tags.map((tag) => {
        const safe = storageApi.escapeHTML(tag);
        return `<span class="tag-pill">${safe}<button type="button" class="tag-remove-btn" data-remove-tag="${safe}" aria-label="Remove tag ${safe}">×</button></span>`;
    }).join("");
    diaryTagsList.querySelectorAll("[data-remove-tag]").forEach((btn) => {
        btn.addEventListener("click", () => {
            const target = btn.dataset.removeTag;
            const currentTags = pages[currentPage].tags || [];
            updateEntryTags(pages[currentPage].id, currentTags.filter((t) => t !== target));
            renderCurrentPageTags();
        });
    });
}

if (diaryTagInput) {
    diaryTagInput.addEventListener("keydown", (event) => {
        if (event.key !== "Enter" && event.key !== ",") return;
        event.preventDefault();
        const raw = diaryTagInput.value.replace(/,/g, "").trim();
        if (!raw || !pages[currentPage]) return;
        const nextTags = [...(pages[currentPage].tags || []), raw];
        updateEntryTags(pages[currentPage].id, nextTags);
        diaryTagInput.value = "";
        renderCurrentPageTags();
    });
}

/*-------------DISPLAY PAGE---------------- */
function displayPage() {
    const current = pages[currentPage];
    if (!current) return;
    heading.value = current.heading;
    entry.value = current.entry;
    date.textContent = current.date;
    pageNumber.textContent =
        `Page ${String(currentPage + 1).padStart(2, "0")} / ${String(pages.length).padStart(2, "0")}`;
    renderCurrentPageTags();
    document.dispatchEvent(new CustomEvent("vintage:page-displayed", { detail: { page: current, index: currentPage } }));
}
/*--------------SAVE----------------*/
function saveCurrentPage() {
    if (!pages[currentPage]) return;
    pages[currentPage].heading = heading.value;
    pages[currentPage].entry = entry.value;
    pages[currentPage].updatedAt = new Date().toISOString();
    persistDiaryPages();
}
/*-------------SAVE BUTTON-------------*/
savePage.addEventListener("click", () => {
    saveCurrentPage();
    savePage.textContent = "✓ Saved";
    setTimeout(() => {
        savePage.textContent = "✓";
    }, 1200);
});
/*-------AUTO SAVE------------*/
heading.addEventListener(
    "input",
    saveCurrentPage
);
entry.addEventListener(
    "input",
    saveCurrentPage
);
/*----------NEXT PAGE---------------*/
next.addEventListener("click", () => {
    saveCurrentPage();
    if (currentPage >= pages.length - 1) {
        return;
    }
    page.classList.add("turn-next");
    setTimeout(() => {
        currentPage++;
        displayPage();
        page.classList.remove("turn-next");
    }, 400);
});
/*---------------PREVIOUS PAGE----------------*/
previous.addEventListener("click", () => {
    saveCurrentPage();
    if (currentPage <= 0) {
        return;
    }
    page.classList.add("turn-previous");
    setTimeout(() => {
        currentPage--;
        displayPage();
        page.classList.remove("turn-previous");
    }, 400);
});
/*------------------NEW PAGE-----------------*/
newPage.addEventListener("click", () => {
    saveCurrentPage();
    pages.push(createBlankPage());
    currentPage = pages.length - 1;
    displayPage();
    persistDiaryPages();
    document.dispatchEvent(new CustomEvent("vintage:data-changed", { detail: { source: "diary" } }));
});
/*--------DELETE PAGE----------------*/
deletePage.addEventListener("click", () => {
    if (!confirm("Delete this diary page?")) {
        return;
    }
    deleteEntryById(pages[currentPage].id);
});

function openEntryById(id) {
    saveCurrentPage();
    const index = pages.findIndex((p) => p.id === id);
    if (index === -1) return false;
    currentPage = index;
    displayPage();
    navigateTo("diary");
    return true;
}

function deleteEntryById(id) {
    const index = pages.findIndex((p) => p.id === id);
    if (index === -1) return false;
    pages.splice(index, 1);
    if (pages.length === 0) {
        pages.push(createBlankPage());
        currentPage = 0;
    } else if (currentPage >= pages.length) {
        currentPage = pages.length - 1;
    } else if (index < currentPage) {
        currentPage = Math.max(0, currentPage - 1);
    }
    persistDiaryPages();
    displayPage();
    document.dispatchEvent(new CustomEvent("vintage:data-changed", { detail: { source: "diary" } }));
    return true;
}

function updateEntryTags(id, tags) {
    const index = pages.findIndex((p) => p.id === id);
    if (index === -1) return false;
    const cleanTags = Array.from(new Set((tags || []).map((t) => String(t).trim()).filter(Boolean)));
    pages[index].tags = cleanTags;
    pages[index].updatedAt = new Date().toISOString();
    persistDiaryPages();
    document.dispatchEvent(new CustomEvent("vintage:data-changed", { detail: { source: "diary" } }));
    return true;
}

function updateEntryFavorite(id, isFavorite) {
    const index = pages.findIndex((p) => p.id === id);
    if (index === -1) return false;
    pages[index].favorite = Boolean(isFavorite);
    pages[index].updatedAt = new Date().toISOString();
    persistDiaryPages();
    displayPage();
    document.dispatchEvent(new CustomEvent("vintage:data-changed", { detail: { source: "diary" } }));
    return true;
}

window.VintageDiary.diaryApp = {
    getPages: () => pages.slice(),
    getCurrentPage: () => pages[currentPage] || null,
    getCurrentIndex: () => currentPage,
    createNewPage: () => {
        saveCurrentPage();
        const fresh = createBlankPage();
        pages.push(fresh);
        currentPage = pages.length - 1;
        persistDiaryPages();
        displayPage();
        navigateTo("diary");
        document.dispatchEvent(new CustomEvent("vintage:data-changed", { detail: { source: "diary" } }));
        return fresh;
    },
    saveCurrentPage,
    openEntryById,
    deleteEntryById,
    updateEntryTags,
    updateEntryFavorite,
    navigateTo
};

displayPage();
/* ============ UNIFIED NAVIGATION ============ */

const scrapbookSection = document.getElementById("scrapbook");
const moodsSection = document.getElementById("moods");
const librarySection = document.getElementById("library");
const lettersSection = document.getElementById("letters");
const favoritesSection = document.getElementById("favorites");
const openScrapbookButton = document.getElementById("openScrapbook");
const backToDiaryButton = document.getElementById("backToDiary");

function getViewMap() {
    return {
        diary,
        library: librarySection,
        scrapbook: scrapbookSection,
        moods: moodsSection,
        letters: lettersSection,
        favorites: favoritesSection
    };
}

function navigateTo(viewName) {
    if (typeof saveCurrentPage === "function" && pages[currentPage]) {
        saveCurrentPage();
    }
    const views = getViewMap();
    const targetKey = views[viewName] ? viewName : "diary";
    Object.keys(views).forEach((key) => {
        const el = views[key];
        if (!el) return;
        if (key === targetKey) {
            el.classList.remove("hidden");
        } else {
            el.classList.add("hidden");
        }
    });
    if (appNav) {
        appNav.querySelectorAll(".nav-btn").forEach((btn) => {
            const isActive = btn.dataset.view === targetKey;
            btn.classList.toggle("active", isActive);
            btn.setAttribute("aria-current", isActive ? "page" : "false");
        });
    }
    document.dispatchEvent(new CustomEvent("vintage:view-changed", { detail: { view: targetKey } }));
}

function openScrapbook() {
    navigateTo("scrapbook");
}

function closeScrapbook() {
    navigateTo("diary");
}

if (appNav) {
    appNav.querySelectorAll(".nav-btn").forEach((btn) => {
        btn.addEventListener("click", () => navigateTo(btn.dataset.view));
    });
}
document.querySelectorAll("[data-view-target]").forEach((btn) => {
    btn.addEventListener("click", () => navigateTo(btn.dataset.viewTarget));
});
if (backToDiaryButton) {
    backToDiaryButton.addEventListener("click", closeScrapbook);
}
if (openScrapbookButton) {
    openScrapbookButton.addEventListener("click", openScrapbook);
}
if (window.VintageDiary && window.VintageDiary.scrapbook) {
    window.VintageDiary.scrapbook.init();
}
if (window.VintageDiary && window.VintageDiary.moods) {
    window.VintageDiary.moods.init();
}
if (window.VintageDiary && window.VintageDiary.library) {
    window.VintageDiary.library.init();
}
if (window.VintageDiary && window.VintageDiary.letters) {
    window.VintageDiary.letters.init();
}
if (window.VintageDiary && window.VintageDiary.ambient) {
    window.VintageDiary.ambient.init();
}
if (window.VintageDiary && window.VintageDiary.favorites) {
    window.VintageDiary.favorites.init();
}