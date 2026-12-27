(function (root) {
    "use strict";

    const STORAGE_KEY = "vintageDiaryFutureLetters";
    const MAX_TITLE_LENGTH = 100;
    const MAX_BODY_LENGTH = 6000;

    function getStorage() {
        if (root.VintageDiary && root.VintageDiary.storage) {
            return root.VintageDiary.storage;
        }
        if (typeof require === "function") {
            return require("./storage.js");
        }
        throw new Error("VintageDiary storage module is required.");
    }

    function getTomorrowISO(baseDate) {
        const storage = getStorage();
        const d = baseDate ? new Date(baseDate) : new Date();
        d.setDate(d.getDate() + 1);
        return storage.getTodayISO(d);
    }

    function validateLetterInput(input, referenceDateISO) {
        const storage = getStorage();
        const today = referenceDateISO || storage.getTodayISO();
        const title = input && typeof input.title === "string" ? input.title.trim() : "";
        const body = input && typeof input.body === "string" ? input.body.trim() : "";
        const revealDate = input && typeof input.revealDate === "string" ? input.revealDate.trim() : "";

        if (!title) {
            return { ok: false, error: "Please give your letter a title." };
        }
        if (title.length > MAX_TITLE_LENGTH) {
            return { ok: false, error: `Title must be ${MAX_TITLE_LENGTH} characters or fewer.` };
        }
        if (!body) {
            return { ok: false, error: "Please write your message before sealing the letter." };
        }
        if (body.length > MAX_BODY_LENGTH) {
            return { ok: false, error: `Letter body must be ${MAX_BODY_LENGTH} characters or fewer.` };
        }
        if (!/^\d{4}-\d{2}-\d{2}$/.test(revealDate)) {
            return { ok: false, error: "Please choose a valid reveal date." };
        }
        if (revealDate <= today) {
            return { ok: false, error: "Reveal date must be a future date (tomorrow or later)." };
        }
        return { ok: true, error: null };
    }

    function isLetterRevealed(letter, referenceDateISO) {
        if (!letter || !/^\d{4}-\d{2}-\d{2}$/.test(letter.revealDate || "")) {
            return false;
        }
        const storage = getStorage();
        const today = referenceDateISO || storage.getTodayISO();
        return today >= letter.revealDate;
    }

    function getDaysUntilReveal(letter, referenceDateISO) {
        if (!letter || !/^\d{4}-\d{2}-\d{2}$/.test(letter.revealDate || "")) {
            return null;
        }
        const storage = getStorage();
        const todayIso = referenceDateISO || storage.getTodayISO();
        const tParts = todayIso.split("-").map(Number);
        const rParts = letter.revealDate.split("-").map(Number);
        const tUtc = Date.UTC(tParts[0], tParts[1] - 1, tParts[2]);
        const rUtc = Date.UTC(rParts[0], rParts[1] - 1, rParts[2]);
        return Math.round((rUtc - tUtc) / (1000 * 60 * 60 * 24));
    }

    function getLetterViewModel(letter, referenceDateISO) {
        const revealed = isLetterRevealed(letter, referenceDateISO);
        const daysLeft = getDaysUntilReveal(letter, referenceDateISO);
        return {
            id: letter.id,
            title: letter.title,
            createdAt: letter.createdAt,
            createdDate: letter.createdDate,
            revealDate: letter.revealDate,
            locked: !revealed,
            daysUntilReveal: revealed ? 0 : Math.max(1, daysLeft || 1),
            // Strictly withhold body from view layer when locked
            body: revealed ? letter.body : null
        };
    }

    function openLetterRecord(letters, id, referenceDateISO) {
        const letter = (letters || []).find((item) => item.id === id);
        if (!letter) {
            return { ok: false, locked: false, error: "Letter not found.", letter: null };
        }
        if (!isLetterRevealed(letter, referenceDateISO)) {
            const days = Math.max(1, getDaysUntilReveal(letter, referenceDateISO) || 1);
            return {
                ok: false,
                locked: true,
                error: `This letter is sealed until ${getStorage().formatDisplayDate(letter.revealDate)} (${days} ${days === 1 ? "day" : "days"} remaining).`,
                letter: null
            };
        }
        return { ok: true, locked: false, error: null, letter: getLetterViewModel(letter, referenceDateISO) };
    }

    function normalizeLetter(raw) {
        const storage = getStorage();
        const createdAt = raw && raw.createdAt ? raw.createdAt : new Date().toISOString();
        const createdDate = raw && /^\d{4}-\d{2}-\d{2}$/.test(raw.createdDate || "")
            ? raw.createdDate
            : storage.parseDateToISO(createdAt);
        return {
            id: raw && raw.id ? String(raw.id) : storage.generateId("letter"),
            title: raw && typeof raw.title === "string" ? raw.title.trim() : "Untitled Letter",
            body: raw && typeof raw.body === "string" ? raw.body.trim() : "",
            createdAt,
            createdDate,
            revealDate: raw && /^\d{4}-\d{2}-\d{2}$/.test(raw.revealDate || "") ? raw.revealDate : getTomorrowISO(),
            updatedAt: raw && raw.updatedAt ? raw.updatedAt : createdAt
        };
    }

    function createLetterRecord(input, referenceDateISO) {
        const check = validateLetterInput(input, referenceDateISO);
        if (!check.ok) {
            return { ok: false, error: check.error, record: null };
        }
        const storage = getStorage();
        const now = new Date();
        const todayIso = referenceDateISO || storage.getTodayISO(now);
        const record = normalizeLetter({
            id: storage.generateId("letter"),
            title: input.title.trim(),
            body: input.body.trim(),
            createdAt: now.toISOString(),
            createdDate: todayIso,
            revealDate: input.revealDate.trim(),
            updatedAt: now.toISOString()
        });
        return { ok: true, error: null, record };
    }

    function loadLetters() {
        const storage = getStorage();
        const res = storage.readJSON(STORAGE_KEY, []);
        if (!res.ok) {
            storage.showToast(res.error, "error");
            return;
        }
        if (Array.isArray(res.value)) {
            state.letters = res.value.map(normalizeLetter);
        }
    }

    function persistLetters(nextList) {
        const storage = getStorage();
        const res = storage.writeJSON(STORAGE_KEY, nextList);
        if (!res.ok) {
            storage.showToast(res.error, "error");
            showLetterError(res.error);
            return res;
        }
        state.letters = nextList;
        return res;
    }

    function updateLettersCount() {
        if (typeof document === "undefined") return;
        const countEl = document.getElementById("lettersCount");
        if (!countEl) return;
        const n = state.letters.length;
        const sealedCount = state.letters.filter((l) => !isLetterRevealed(l)).length;
        countEl.textContent = n === 0
            ? "0 scheduled letters"
            : `${n} ${n === 1 ? "letter" : "letters"} (${sealedCount} sealed)`;
    }

    function showLetterError(message) {
        if (typeof document === "undefined") return;
        const el = document.getElementById("letterError");
        if (!el) return;
        if (message) {
            el.textContent = message;
            el.classList.remove("hidden");
        } else {
            el.textContent = "";
            el.classList.add("hidden");
        }
    }

    function renderComposer() {
        if (typeof document === "undefined") return;
        const host = document.getElementById("lettersComposerHost");
        if (!host) return;
        const minDate = getTomorrowISO();

        host.innerHTML = `
            <form id="letterForm" class="letter-form" novalidate>
                <div class="letter-form-row">
                    <div class="letter-field-grow">
                        <label class="field-label" for="letterTitle">Letter Title</label>
                        <input type="text" id="letterTitle" maxlength="${MAX_TITLE_LENGTH}" placeholder="To the person I am becoming...">
                    </div>
                    <div class="letter-field-date">
                        <label class="field-label" for="letterRevealDate">Reveal Date</label>
                        <input type="date" id="letterRevealDate" min="${minDate}" value="${minDate}">
                    </div>
                </div>
                <label class="field-label" for="letterBody">Your Letter</label>
                <textarea id="letterBody" rows="6" maxlength="${MAX_BODY_LENGTH}" placeholder="Dear future me..."></textarea>
                <p id="letterError" class="form-error hidden" role="alert"></p>
                <div class="letter-form-actions">
                    <button type="submit" class="btn-primary">Seal &amp; Schedule Letter</button>
                    <button type="button" id="letterClearBtn" class="btn-secondary">Clear</button>
                </div>
            </form>
        `;

        const form = document.getElementById("letterForm");
        const clearBtn = document.getElementById("letterClearBtn");
        if (clearBtn) {
            clearBtn.addEventListener("click", () => {
                const titleInput = document.getElementById("letterTitle");
                const bodyInput = document.getElementById("letterBody");
                const dateInput = document.getElementById("letterRevealDate");
                if (titleInput) titleInput.value = "";
                if (bodyInput) bodyInput.value = "";
                if (dateInput) dateInput.value = minDate;
                showLetterError("");
            });
        }
        if (form) {
            form.addEventListener("submit", (event) => {
                event.preventDefault();
                const storage = getStorage();
                const titleInput = document.getElementById("letterTitle");
                const bodyInput = document.getElementById("letterBody");
                const dateInput = document.getElementById("letterRevealDate");
                const created = createLetterRecord({
                    title: titleInput ? titleInput.value : "",
                    body: bodyInput ? bodyInput.value : "",
                    revealDate: dateInput ? dateInput.value : ""
                });
                if (!created.ok) {
                    showLetterError(created.error);
                    return;
                }
                const saved = persistLetters([created.record, ...state.letters]);
                if (!saved.ok) {
                    return;
                }
                showLetterError("");
                if (titleInput) titleInput.value = "";
                if (bodyInput) bodyInput.value = "";
                if (dateInput) dateInput.value = minDate;
                updateLettersCount();
                renderShelf();
                storage.showToast(`Letter sealed until ${storage.formatDisplayDate(created.record.revealDate)}.`, "success");
            });
        }
    }

    function renderReader() {
        if (typeof document === "undefined") return;
        const host = document.getElementById("lettersReaderHost");
        if (!host) return;
        if (!state.openLetterId) {
            host.innerHTML = "";
            host.classList.add("hidden");
            return;
        }
        const storage = getStorage();
        const result = openLetterRecord(state.letters, state.openLetterId);
        if (!result.ok) {
            state.openLetterId = null;
            host.innerHTML = "";
            host.classList.add("hidden");
            storage.showToast(result.error, "error");
            return;
        }
        const letter = result.letter;
        host.classList.remove("hidden");
        host.innerHTML = `
            <article class="letter-reader-card" aria-label="Revealed letter reader">
                <div class="letter-reader-header">
                    <div>
                        <p class="section-subtitle">Unsealed Letter</p>
                        <h3>${storage.escapeHTML(letter.title)}</h3>
                    </div>
                    <button type="button" class="btn-secondary btn-sm" id="closeLetterReader">Close</button>
                </div>
                <p class="envelope-meta">
                    Written on <strong>${storage.escapeHTML(storage.formatDisplayDate(letter.createdDate))}</strong>
                    · Revealed on <strong>${storage.escapeHTML(storage.formatDisplayDate(letter.revealDate))}</strong>
                </p>
                <div class="letter-reader-body">${storage.escapeHTML(letter.body).replace(/\n/g, "<br>")}</div>
            </article>
        `;
        const closeBtn = document.getElementById("closeLetterReader");
        if (closeBtn) {
            closeBtn.addEventListener("click", () => {
                state.openLetterId = null;
                renderReader();
            });
        }
    }

    function updateLetterRecord(letters, id, patch, referenceDateISO) {
        const index = (letters || []).findIndex((item) => item.id === id);
        if (index === -1) {
            return { ok: false, error: "Letter not found.", letters };
        }
        const storage = getStorage();
        const today = referenceDateISO || storage.getTodayISO();
        const current = letters[index];
        const revealed = isLetterRevealed(current, today);

        const nextTitle = patch.title !== undefined ? String(patch.title).trim() : current.title;
        if (!nextTitle) {
            return { ok: false, error: "Letter title cannot be empty.", letters };
        }
        if (nextTitle.length > MAX_TITLE_LENGTH) {
            return { ok: false, error: `Title must be ${MAX_TITLE_LENGTH} characters or fewer.`, letters };
        }

        if (!revealed) {
            // Respect reveal-date lock: refuse body edits and refuse moving reveal date to today or past
            if (patch.body !== undefined && patch.body !== null) {
                return {
                    ok: false,
                    locked: true,
                    error: "A sealed letter's body cannot be viewed or edited before its reveal date.",
                    letters
                };
            }
            const nextReveal = patch.revealDate !== undefined ? String(patch.revealDate).trim() : current.revealDate;
            if (!/^\d{4}-\d{2}-\d{2}$/.test(nextReveal) || nextReveal <= today) {
                return {
                    ok: false,
                    locked: true,
                    error: "A sealed letter's reveal date must remain in the future.",
                    letters
                };
            }
            const nextList = letters.slice();
            nextList[index] = {
                ...current,
                title: nextTitle,
                revealDate: nextReveal,
                updatedAt: new Date().toISOString()
            };
            return { ok: true, error: null, letters: nextList, record: getLetterViewModel(nextList[index], today) };
        }

        // Revealed letter: title and body may be edited freely
        const nextBody = patch.body !== undefined ? String(patch.body).trim() : current.body;
        if (!nextBody) {
            return { ok: false, error: "Letter body cannot be empty.", letters };
        }
        if (nextBody.length > MAX_BODY_LENGTH) {
            return { ok: false, error: `Letter body must be ${MAX_BODY_LENGTH} characters or fewer.`, letters };
        }
        const nextList = letters.slice();
        nextList[index] = {
            ...current,
            title: nextTitle,
            body: nextBody,
            updatedAt: new Date().toISOString()
        };
        return { ok: true, error: null, letters: nextList, record: getLetterViewModel(nextList[index], today) };
    }

    function deleteLetterRecord(letters, id) {
        const index = (letters || []).findIndex((item) => item.id === id);
        if (index === -1) {
            return { ok: false, error: "Letter not found.", letters };
        }
        return { ok: true, error: null, letters: letters.filter((item) => item.id !== id) };
    }

    function renderShelf() {
        if (typeof document === "undefined") return;
        const host = document.getElementById("lettersShelfHost");
        if (!host) return;
        const storage = getStorage();

        if (state.letters.length === 0) {
            host.innerHTML = `<p class="scrapbook-empty">Your sealed and revealed letters will appear here... Write one above to send a note across time.</p>`;
            return;
        }

        const viewModels = state.letters
            .map((letter) => getLetterViewModel(letter))
            .sort((a, b) => a.revealDate.localeCompare(b.revealDate));

        const sealed = viewModels.filter((vm) => vm.locked);
        const revealed = viewModels.filter((vm) => !vm.locked);

        const renderCard = (vm) => {
            const safeId = storage.escapeHTML(vm.id);
            const safeTitle = storage.escapeHTML(vm.title);
            const revealLabel = storage.escapeHTML(storage.formatDisplayDate(vm.revealDate));
            const writtenLabel = storage.escapeHTML(storage.formatDisplayDate(vm.createdDate));
            const minDate = getTomorrowISO();
            const isEditing = state.editingId === vm.id;
            const countdownText = vm.locked
                ? `Opens in ${vm.daysUntilReveal} ${vm.daysUntilReveal === 1 ? "day" : "days"}`
                : "Ready to open";

            if (isEditing) {
                return `
                    <article class="letter-envelope ${vm.locked ? "letter-locked" : "letter-revealed"}" data-letter-id="${safeId}">
                        <form class="letter-inline-edit" data-edit-letter-id="${safeId}" data-letter-locked="${vm.locked ? "true" : "false"}">
                            <label class="field-label" for="edit-letter-title-${safeId}">Title</label>
                            <input type="text" id="edit-letter-title-${safeId}" name="title" maxlength="${MAX_TITLE_LENGTH}" value="${safeTitle}">
                            ${vm.locked
                                ? `<label class="field-label" for="edit-letter-date-${safeId}">Reveal Date (future only)</label>
                                   <input type="date" id="edit-letter-date-${safeId}" name="revealDate" min="${minDate}" value="${storage.escapeHTML(vm.revealDate)}">
                                   <p class="envelope-lock-note">Body remains sealed until the reveal date.</p>`
                                : `<label class="field-label" for="edit-letter-body-${safeId}">Body</label>
                                   <textarea id="edit-letter-body-${safeId}" name="body" rows="4" maxlength="${MAX_BODY_LENGTH}">${storage.escapeHTML(vm.body || "")}</textarea>`
                            }
                            <div class="polaroid-edit-actions">
                                <button type="submit" class="btn-primary btn-sm">Save</button>
                                <button type="button" class="btn-secondary btn-sm" data-action="cancel-letter-edit">Cancel</button>
                            </div>
                        </form>
                    </article>
                `;
            }

            return `
                <article class="letter-envelope ${vm.locked ? "letter-locked" : "letter-revealed"}" data-letter-id="${safeId}">
                    <div class="envelope-top">
                        <span class="wax-seal" aria-hidden="true">${vm.locked ? "🔒" : "✉"}</span>
                        <span class="letter-status-pill ${vm.locked ? "status-sealed" : "status-open"}">${countdownText}</span>
                    </div>
                    <h4 class="envelope-title">${safeTitle}</h4>
                    <p class="envelope-meta">Written ${writtenLabel}</p>
                    <p class="envelope-meta">Reveal date: <strong>${revealLabel}</strong></p>
                    ${vm.locked
                        ? `<p class="envelope-lock-note">Sealed by time. Its words will unlock on ${revealLabel}.</p>`
                        : `<p class="envelope-ready-note">The seal is ready to be broken.</p>`
                    }
                    <div class="envelope-actions">
                        ${vm.locked
                            ? `<button type="button" class="btn-secondary btn-sm" disabled aria-disabled="true">Sealed</button>`
                            : `<button type="button" class="btn-primary btn-sm" data-action="open-letter" data-id="${safeId}">Open</button>`
                        }
                        <button type="button" class="icon-btn" data-action="edit-letter" data-id="${safeId}" aria-label="Edit letter" title="${vm.locked ? "Reschedule or rename" : "Edit letter"}">✎</button>
                        <button type="button" class="icon-btn icon-btn-danger" data-action="delete-letter" data-id="${safeId}" aria-label="Delete letter" title="Delete">🗑</button>
                    </div>
                </article>
            `;
        };

        host.innerHTML = `
            <div class="letters-group">
                <h3 class="subsection-heading">Ready to Open (${revealed.length})</h3>
                ${revealed.length === 0
                    ? `<p class="letters-group-empty">No letters have reached their reveal date yet.</p>`
                    : `<div class="letters-grid">${revealed.map(renderCard).join("")}</div>`
                }
            </div>
            <div class="letters-group">
                <h3 class="subsection-heading">Sealed Time Capsules (${sealed.length})</h3>
                ${sealed.length === 0
                    ? `<p class="letters-group-empty">You have no sealed letters waiting right now.</p>`
                    : `<div class="letters-grid">${sealed.map(renderCard).join("")}</div>`
                }
            </div>
        `;
        host.querySelectorAll("[data-action='open-letter']").forEach((btn) => {
            btn.addEventListener("click", () => {
                const res = openLetterRecord(state.letters, btn.dataset.id);
                if (!res.ok) {
                    storage.showToast(res.error, "error");
                    return;
                }
                state.openLetterId = btn.dataset.id;
                renderReader();
                const readerHost = document.getElementById("lettersReaderHost");
                if (readerHost && readerHost.scrollIntoView) {
                    readerHost.scrollIntoView({ behavior: "smooth", block: "nearest" });
                }
            });
        });
        host.querySelectorAll("[data-action='edit-letter']").forEach((btn) => {
            btn.addEventListener("click", () => {
                state.editingId = btn.dataset.id;
                renderShelf();
            });
        });
        host.querySelectorAll("[data-action='cancel-letter-edit']").forEach((btn) => {
            btn.addEventListener("click", () => {
                state.editingId = null;
                renderShelf();
            });
        });
        host.querySelectorAll(".letter-inline-edit").forEach((editForm) => {
            editForm.addEventListener("submit", (event) => {
                event.preventDefault();
                const id = editForm.dataset.editLetterId;
                const locked = editForm.dataset.letterLocked === "true";
                const titleField = editForm.querySelector("input[name='title']");
                const patch = { title: titleField ? titleField.value : "" };
                if (locked) {
                    const dateField = editForm.querySelector("input[name='revealDate']");
                    patch.revealDate = dateField ? dateField.value : "";
                } else {
                    const bodyField = editForm.querySelector("textarea[name='body']");
                    patch.body = bodyField ? bodyField.value : "";
                }
                const result = updateLetterRecord(state.letters, id, patch);
                if (!result.ok) {
                    storage.showToast(result.error, "error");
                    return;
                }
                const saved = persistLetters(result.letters);
                if (!saved.ok) return;
                state.editingId = null;
                updateLettersCount();
                renderReader();
                renderShelf();
                storage.showToast(locked ? "Sealed letter schedule updated." : "Letter updated.", "success");
            });
        });
        host.querySelectorAll("[data-action='delete-letter']").forEach((btn) => {
            btn.addEventListener("click", () => {
                const id = btn.dataset.id;
                if (typeof confirm === "function" && !confirm("Delete this scheduled letter permanently?")) {
                    return;
                }
                const result = deleteLetterRecord(state.letters, id);
                if (!result.ok) {
                    storage.showToast(result.error, "error");
                    return;
                }
                const saved = persistLetters(result.letters);
                if (!saved.ok) return;
                if (state.openLetterId === id) {
                    state.openLetterId = null;
                }
                updateLettersCount();
                renderReader();
                renderShelf();
                storage.showToast("Letter deleted.", "info");
            });
        });
    }

    const state = {
        letters: [],
        editingId: null,
        openLetterId: null,
        initialized: false
    };

    function init() {
        if (typeof document === "undefined" || state.initialized) {
            return;
        }
        if (!document.getElementById("lettersComposerHost")) {
            return;
        }
        state.initialized = true;
        loadLetters();
        updateLettersCount();
        renderComposer();
        renderShelf();
    }

    const api = {
        STORAGE_KEY,
        MAX_TITLE_LENGTH,
        MAX_BODY_LENGTH,
        getTomorrowISO,
        validateLetterInput,
        isLetterRevealed,
        getDaysUntilReveal,
        getLetterViewModel,
        openLetterRecord,
        normalizeLetter,
        createLetterRecord,
        updateLetterRecord,
        deleteLetterRecord,
        renderShelf,
        getLettersViewModels: (refDate) => state.letters.map((l) => getLetterViewModel(l, refDate)),
        init
    };

    root.VintageDiary = root.VintageDiary || {};
    root.VintageDiary.letters = api;

    if (typeof module !== "undefined" && module.exports) {
        module.exports = api;
    }
})(typeof window !== "undefined" ? window : globalThis);
