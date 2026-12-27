(function (root) {
    "use strict";

    const STORAGE_KEY = "vintageDiaryMoods";
    const MAX_NOTE_LENGTH = 300;

    const MOOD_OPTIONS = [
        { id: "joyful", label: "Joyful", icon: "☀️", color: "#d69c39" },
        { id: "calm", label: "Calm", icon: "🍃", color: "#6f8d65" },
        { id: "grateful", label: "Grateful", icon: "🌷", color: "#b86b7a" },
        { id: "nostalgic", label: "Nostalgic", icon: "🍂", color: "#9e6b47" },
        { id: "reflective", label: "Reflective", icon: "🌙", color: "#4e6487" },
        { id: "tired", label: "Tired", icon: "☕", color: "#7d6856" },
        { id: "anxious", label: "Anxious", icon: "🌧", color: "#607385" },
        { id: "heavy", label: "Heavy", icon: "🕯", color: "#6b4744" }
    ];

    function getStorage() {
        if (root.VintageDiary && root.VintageDiary.storage) {
            return root.VintageDiary.storage;
        }
        if (typeof require === "function") {
            return require("./storage.js");
        }
        throw new Error("VintageDiary storage module is required.");
    }

    function getMoodMeta(moodId) {
        return MOOD_OPTIONS.find((m) => m.id === moodId) || MOOD_OPTIONS[0];
    }

    function validateMoodInput(input) {
        const moodId = input && typeof input.mood === "string" ? input.mood.trim() : "";
        const note = input && typeof input.note === "string" ? input.note.trim() : "";
        if (!moodId || !MOOD_OPTIONS.some((m) => m.id === moodId)) {
            return { ok: false, error: "Please select how you are feeling first." };
        }
        if (note.length > MAX_NOTE_LENGTH) {
            return { ok: false, error: `Mood note must be ${MAX_NOTE_LENGTH} characters or fewer.` };
        }
        return { ok: true, error: null };
    }

    function normalizeMoodEntry(raw) {
        const storage = getStorage();
        const createdAt = raw && raw.createdAt ? raw.createdAt : new Date().toISOString();
        const parsed = new Date(createdAt);
        const safeDate = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
        const moodId = raw && MOOD_OPTIONS.some((m) => m.id === raw.mood) ? raw.mood : "calm";
        return {
            id: raw && raw.id ? String(raw.id) : storage.generateId("mood"),
            mood: moodId,
            note: raw && typeof raw.note === "string" ? raw.note.trim() : "",
            createdAt: safeDate.toISOString(),
            isoDate: raw && /^\d{4}-\d{2}-\d{2}$/.test(raw.isoDate || "") ? raw.isoDate : storage.getTodayISO(safeDate),
            dateLabel: storage.formatDisplayDate(safeDate),
            timeLabel: storage.formatTime(safeDate),
            updatedAt: raw && raw.updatedAt ? raw.updatedAt : safeDate.toISOString()
        };
    }

    function createMoodRecord(input, nowDate) {
        const check = validateMoodInput(input);
        if (!check.ok) {
            return { ok: false, error: check.error, record: null };
        }
        const storage = getStorage();
        const timestamp = nowDate ? new Date(nowDate) : new Date();
        const iso = timestamp.toISOString();
        const record = normalizeMoodEntry({
            id: storage.generateId("mood"),
            mood: input.mood.trim(),
            note: (input.note || "").trim(),
            createdAt: iso,
            isoDate: storage.getTodayISO(timestamp),
            updatedAt: iso
        });
        return { ok: true, error: null, record };
    }

    const state = {
        entries: [],
        selectedMood: "",
        noteDraft: "",
        editingId: null,
        filterDate: "",
        calendarMonth: new Date().getMonth(),
        calendarYear: new Date().getFullYear(),
        initialized: false
    };

    function loadMoods() {
        const storage = getStorage();
        const res = storage.readJSON(STORAGE_KEY, []);
        if (!res.ok) {
            storage.showToast(res.error, "error");
            return;
        }
        if (Array.isArray(res.value)) {
            state.entries = res.value.map(normalizeMoodEntry);
        }
    }

    function persistMoods(nextList) {
        const storage = getStorage();
        const res = storage.writeJSON(STORAGE_KEY, nextList);
        if (!res.ok) {
            storage.showToast(res.error, "error");
            showMoodError(res.error);
            return res;
        }
        state.entries = nextList;
        return res;
    }

    function getEntries() {
        return state.entries.slice();
    }

    function updateMoodCount() {
        if (typeof document === "undefined") return;
        const countEl = document.getElementById("moodCount");
        if (!countEl) return;
        const n = state.entries.length;
        countEl.textContent = n === 1 ? "1 logged mood" : `${n} logged moods`;
    }

    function renderComposer() {
        if (typeof document === "undefined") return;
        const host = document.getElementById("moodComposerHost");
        if (!host) return;
        const storage = getStorage();

        host.innerHTML = `
            <form id="moodForm" class="mood-form" novalidate>
                <fieldset class="mood-fieldset">
                    <legend class="field-label">Select a mood</legend>
                    <div class="mood-options-grid" role="radiogroup" aria-label="Mood choices">
                        ${MOOD_OPTIONS.map((m) => {
                            const selected = state.selectedMood === m.id;
                            return `
                                <button
                                    type="button"
                                    class="mood-option ${selected ? "selected" : ""}"
                                    data-mood-id="${m.id}"
                                    role="radio"
                                    aria-checked="${selected ? "true" : "false"}"
                                    style="--mood-accent: ${m.color}"
                                >
                                    <span class="mood-icon" aria-hidden="true">${m.icon}</span>
                                    <span class="mood-label">${storage.escapeHTML(m.label)}</span>
                                </button>
                            `;
                        }).join("")}
                    </div>
                </fieldset>

                <label class="field-label" for="moodNote">Add a reflection note (optional)</label>
                <textarea id="moodNote" rows="2" maxlength="${MAX_NOTE_LENGTH}" placeholder="What brought about this feeling today?">${storage.escapeHTML(state.noteDraft)}</textarea>

                <p id="moodError" class="form-error hidden" role="alert"></p>

                <div class="mood-form-actions">
                    <button type="submit" class="btn-primary">Log Mood</button>
                    <button type="button" id="moodResetBtn" class="btn-secondary">Reset</button>
                </div>
            </form>
        `;

        host.querySelectorAll(".mood-option").forEach((btn) => {
            btn.addEventListener("click", () => {
                state.selectedMood = btn.dataset.moodId;
                host.querySelectorAll(".mood-option").forEach((other) => {
                    const isSelected = other === btn;
                    other.classList.toggle("selected", isSelected);
                    other.setAttribute("aria-checked", isSelected ? "true" : "false");
                });
                showMoodError("");
            });
        });

        const noteField = document.getElementById("moodNote");
        if (noteField) {
            noteField.addEventListener("input", () => {
                state.noteDraft = noteField.value;
            });
        }

        const resetBtn = document.getElementById("moodResetBtn");
        if (resetBtn) {
            resetBtn.addEventListener("click", () => {
                state.selectedMood = "";
                state.noteDraft = "";
                renderComposer();
            });
        }

        const form = document.getElementById("moodForm");
        if (form) {
            form.addEventListener("submit", (event) => {
                event.preventDefault();
                const storage = getStorage();
                const created = createMoodRecord({
                    mood: state.selectedMood,
                    note: noteField ? noteField.value : ""
                });
                if (!created.ok) {
                    showMoodError(created.error);
                    return;
                }
                const saved = persistMoods([created.record, ...state.entries]);
                if (!saved.ok) {
                    return;
                }
                state.selectedMood = "";
                state.noteDraft = "";
                showMoodError("");
                updateMoodCount();
                renderComposer();
                renderHistory();
                storage.showToast(`Mood logged at ${created.record.timeLabel}.`, "success");
            });
        }
    }

    function showMoodError(message) {
        const el = document.getElementById("moodError");
        if (!el) return;
        if (message) {
            el.textContent = message;
            el.classList.remove("hidden");
        } else {
            el.textContent = "";
            el.classList.add("hidden");
        }
    }

    function renderHistory() {
        if (typeof document === "undefined") return;
        const host = document.getElementById("moodHistoryHost");
        if (!host) return;
        const storage = getStorage();

        const sorted = [...state.entries].sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
        const filtered = state.filterDate
            ? sorted.filter((entry) => entry.isoDate === state.filterDate)
            : sorted;

        const filterBanner = state.filterDate
            ? `<div class="filter-banner">
                    <span>Showing moods on <strong>${storage.escapeHTML(storage.formatDisplayDate(state.filterDate))}</strong></span>
                    <button type="button" class="btn-secondary btn-sm" id="clearMoodDateFilter">Show All</button>
               </div>`
            : "";

        if (filtered.length === 0) {
            host.innerHTML = `
                <h3 class="subsection-heading">Mood History</h3>
                ${filterBanner}
                <p class="scrapbook-empty">${state.filterDate ? "No moods logged on this date." : "Your mood reflections will appear here... Select a mood above to start tracking."}</p>
            `;
            bindHistoryClearFilter();
            return;
        }

        host.innerHTML = `
            <h3 class="subsection-heading">Mood History</h3>
            ${filterBanner}
            <div class="mood-history-list">
                ${filtered.map((entry) => {
                    const meta = getMoodMeta(entry.mood);
                    const noteText = entry.note
                        ? `<p class="mood-entry-note">${storage.escapeHTML(entry.note)}</p>`
                        : `<p class="mood-entry-note mood-entry-note-empty">No reflection note added.</p>`;
                    return `
                        <article class="mood-entry-card" data-mood-entry-id="${storage.escapeHTML(entry.id)}" style="--mood-accent: ${meta.color}">
                            <div class="mood-entry-badge" aria-hidden="true">${meta.icon}</div>
                            <div class="mood-entry-content">
                                <div class="mood-entry-header">
                                    <span class="mood-entry-title">${storage.escapeHTML(meta.label)}</span>
                                    <span class="mood-entry-time">${storage.escapeHTML(entry.dateLabel)} · ${storage.escapeHTML(entry.timeLabel)}</span>
                                </div>
                                ${noteText}
                            </div>
                            <div class="mood-entry-actions"></div>
                        </article>
                    `;
                }).join("")}
            </div>
        `;
        bindHistoryClearFilter();
    }

    function bindHistoryClearFilter() {
        const btn = document.getElementById("clearMoodDateFilter");
        if (btn) {
            btn.addEventListener("click", () => {
                state.filterDate = "";
                renderHistory();
            });
        }
    }

    function init() {
        if (typeof document === "undefined" || state.initialized) {
            return;
        }
        if (!document.getElementById("moodComposerHost")) {
            return;
        }
        state.initialized = true;
        loadMoods();
        updateMoodCount();
        renderComposer();
        renderHistory();
    }

    const api = {
        STORAGE_KEY,
        MAX_NOTE_LENGTH,
        MOOD_OPTIONS,
        getMoodMeta,
        validateMoodInput,
        normalizeMoodEntry,
        createMoodRecord,
        getEntries,
        renderHistory,
        init
    };

    root.VintageDiary = root.VintageDiary || {};
    root.VintageDiary.moods = api;

    if (typeof module !== "undefined" && module.exports) {
        module.exports = api;
    }
})(typeof window !== "undefined" ? window : globalThis);
