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
                const titleInput = document.getElementById("letterTitle");
                const bodyInput = document.getElementById("letterBody");
                const dateInput = document.getElementById("letterRevealDate");
                const check = validateLetterInput({
                    title: titleInput ? titleInput.value : "",
                    body: bodyInput ? bodyInput.value : "",
                    revealDate: dateInput ? dateInput.value : ""
                });
                if (!check.ok) {
                    showLetterError(check.error);
                    return;
                }
                showLetterError("");
            });
        }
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
        renderComposer();
    }

    const api = {
        STORAGE_KEY,
        MAX_TITLE_LENGTH,
        MAX_BODY_LENGTH,
        getTomorrowISO,
        validateLetterInput,
        init
    };

    root.VintageDiary = root.VintageDiary || {};
    root.VintageDiary.letters = api;

    if (typeof module !== "undefined" && module.exports) {
        module.exports = api;
    }
})(typeof window !== "undefined" ? window : globalThis);
