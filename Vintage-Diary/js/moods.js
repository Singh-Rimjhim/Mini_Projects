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
                renderInsights();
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

    function updateMoodRecord(entries, id, patch) {
        const index = entries.findIndex((item) => item.id === id);
        if (index === -1) {
            return { ok: false, error: "Mood entry not found.", entries };
        }
        const current = entries[index];
        const nextMood = patch.mood !== undefined ? String(patch.mood).trim() : current.mood;
        const nextNote = patch.note !== undefined ? String(patch.note).trim() : current.note;
        const check = validateMoodInput({ mood: nextMood, note: nextNote });
        if (!check.ok) {
            return { ok: false, error: check.error, entries };
        }
        const nextList = entries.slice();
        nextList[index] = {
            ...current,
            mood: nextMood,
            note: nextNote,
            updatedAt: new Date().toISOString()
        };
        return { ok: true, error: null, entries: nextList, record: nextList[index] };
    }

    function deleteMoodRecord(entries, id) {
        const index = entries.findIndex((item) => item.id === id);
        if (index === -1) {
            return { ok: false, error: "Mood entry not found.", entries };
        }
        return { ok: true, error: null, entries: entries.filter((item) => item.id !== id) };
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
                    const safeId = storage.escapeHTML(entry.id);
                    if (state.editingId === entry.id) {
                        return `
                            <article class="mood-entry-card mood-entry-editing" data-mood-entry-id="${safeId}" style="--mood-accent: ${meta.color}">
                                <form class="mood-inline-edit" data-edit-mood-id="${safeId}">
                                    <div class="mood-edit-row">
                                        <label class="field-label" for="edit-mood-select-${safeId}">Mood</label>
                                        <select id="edit-mood-select-${safeId}" name="mood">
                                            ${MOOD_OPTIONS.map((opt) => `<option value="${opt.id}" ${opt.id === entry.mood ? "selected" : ""}>${opt.icon} ${storage.escapeHTML(opt.label)}</option>`).join("")}
                                        </select>
                                    </div>
                                    <label class="field-label" for="edit-mood-note-${safeId}">Note</label>
                                    <textarea id="edit-mood-note-${safeId}" name="note" rows="2" maxlength="${MAX_NOTE_LENGTH}">${storage.escapeHTML(entry.note || "")}</textarea>
                                    <div class="polaroid-edit-actions">
                                        <button type="submit" class="btn-primary btn-sm">Save Changes</button>
                                        <button type="button" class="btn-secondary btn-sm" data-action="cancel-mood-edit">Cancel</button>
                                    </div>
                                </form>
                            </article>
                        `;
                    }
                    const noteText = entry.note
                        ? `<p class="mood-entry-note">${storage.escapeHTML(entry.note)}</p>`
                        : `<p class="mood-entry-note mood-entry-note-empty">No reflection note added.</p>`;
                    return `
                        <article class="mood-entry-card" data-mood-entry-id="${safeId}" style="--mood-accent: ${meta.color}">
                            <div class="mood-entry-badge" aria-hidden="true">${meta.icon}</div>
                            <div class="mood-entry-content">
                                <div class="mood-entry-header">
                                    <span class="mood-entry-title">${storage.escapeHTML(meta.label)}</span>
                                    <span class="mood-entry-time">${storage.escapeHTML(entry.dateLabel)} · ${storage.escapeHTML(entry.timeLabel)}</span>
                                </div>
                                ${noteText}
                            </div>
                            <div class="mood-entry-actions">
                                <button type="button" class="icon-btn" data-action="edit-mood" data-id="${safeId}" aria-label="Edit mood entry" title="Edit">✎</button>
                                <button type="button" class="icon-btn icon-btn-danger" data-action="delete-mood" data-id="${safeId}" aria-label="Delete mood entry" title="Delete">🗑</button>
                            </div>
                        </article>
                    `;
                }).join("")}
            </div>
        `;
        bindHistoryClearFilter();
        bindHistoryEntryActions(host);
    }

    function bindHistoryEntryActions(host) {
        const storage = getStorage();
        host.querySelectorAll("[data-action='edit-mood']").forEach((btn) => {
            btn.addEventListener("click", () => {
                state.editingId = btn.dataset.id;
                renderHistory();
            });
        });
        host.querySelectorAll("[data-action='cancel-mood-edit']").forEach((btn) => {
            btn.addEventListener("click", () => {
                state.editingId = null;
                renderHistory();
            });
        });
        host.querySelectorAll(".mood-inline-edit").forEach((editForm) => {
            editForm.addEventListener("submit", (event) => {
                event.preventDefault();
                const id = editForm.dataset.editMoodId;
                const moodSelect = editForm.querySelector("select[name='mood']");
                const noteField = editForm.querySelector("textarea[name='note']");
                const result = updateMoodRecord(state.entries, id, {
                    mood: moodSelect ? moodSelect.value : "",
                    note: noteField ? noteField.value : ""
                });
                if (!result.ok) {
                    storage.showToast(result.error, "error");
                    return;
                }
                const saved = persistMoods(result.entries);
                if (!saved.ok) return;
                state.editingId = null;
                updateMoodCount();
                renderInsights();
                renderHistory();
                storage.showToast("Mood entry updated.", "success");
            });
        });
        host.querySelectorAll("[data-action='delete-mood']").forEach((btn) => {
            btn.addEventListener("click", () => {
                const id = btn.dataset.id;
                if (typeof confirm === "function" && !confirm("Delete this mood entry?")) {
                    return;
                }
                const result = deleteMoodRecord(state.entries, id);
                if (!result.ok) {
                    storage.showToast(result.error, "error");
                    return;
                }
                const saved = persistMoods(result.entries);
                if (!saved.ok) return;
                updateMoodCount();
                renderInsights();
                renderHistory();
                storage.showToast("Mood entry deleted.", "info");
            });
        });
    }

    function computeMoodStats(entries) {
        const counts = {};
        MOOD_OPTIONS.forEach((m) => {
            counts[m.id] = 0;
        });
        entries.forEach((entry) => {
            if (counts[entry.mood] !== undefined) {
                counts[entry.mood] += 1;
            }
        });
        const total = entries.length;
        return MOOD_OPTIONS.map((m) => ({
            ...m,
            count: counts[m.id],
            percent: total > 0 ? Math.round((counts[m.id] / total) * 100) : 0
        })).sort((a, b) => b.count - a.count);
    }

    function buildCalendarMonth(entries, year, month) {
        const firstDay = new Date(year, month, 1);
        const startWeekday = firstDay.getDay();
        const daysInMonth = new Date(year, month + 1, 0).getDate();
        const byDate = {};

        entries.forEach((entry) => {
            if (!byDate[entry.isoDate]) {
                byDate[entry.isoDate] = [];
            }
            byDate[entry.isoDate].push(entry);
        });

        const cells = [];
        for (let i = 0; i < startWeekday; i++) {
            cells.push({ empty: true });
        }
        for (let day = 1; day <= daysInMonth; day++) {
            const iso = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
            const dayEntries = (byDate[iso] || []).sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
            cells.push({
                empty: false,
                day,
                iso,
                entries: dayEntries,
                latestMood: dayEntries.length > 0 ? getMoodMeta(dayEntries[0].mood) : null
            });
        }
        return cells;
    }

    function renderInsights() {
        if (typeof document === "undefined") return;
        const host = document.getElementById("moodInsightsHost");
        if (!host) return;
        const storage = getStorage();

        const monthLabel = new Date(state.calendarYear, state.calendarMonth, 1).toLocaleDateString("en-IN", {
            month: "long",
            year: "numeric"
        });
        const cells = buildCalendarMonth(state.entries, state.calendarYear, state.calendarMonth);
        const stats = computeMoodStats(state.entries);
        const maxCount = Math.max(1, ...stats.map((s) => s.count));
        const todayIso = storage.getTodayISO();

        host.innerHTML = `
            <div class="mood-insights-grid">
                <section class="mood-card" aria-label="Monthly mood calendar">
                    <div class="calendar-header">
                        <button type="button" class="icon-btn" id="moodCalPrev" aria-label="Previous month">‹</button>
                        <h3>${storage.escapeHTML(monthLabel)}</h3>
                        <button type="button" class="icon-btn" id="moodCalNext" aria-label="Next month">›</button>
                    </div>
                    <div class="calendar-weekdays" aria-hidden="true">
                        <span>Sun</span><span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span>
                    </div>
                    <div class="calendar-grid">
                        ${cells.map((cell) => {
                            if (cell.empty) {
                                return `<span class="calendar-cell calendar-empty" aria-hidden="true"></span>`;
                            }
                            const isToday = cell.iso === todayIso;
                            const isSelected = cell.iso === state.filterDate;
                            const hasMood = Boolean(cell.latestMood);
                            const titleText = hasMood
                                ? `${storage.formatDisplayDate(cell.iso)}: ${cell.entries.length} logged (${cell.latestMood.label})`
                                : `${storage.formatDisplayDate(cell.iso)}: No mood logged`;
                            const accentStyle = hasMood ? `style="--day-accent: ${cell.latestMood.color}"` : "";
                            return `
                                <button
                                    type="button"
                                    class="calendar-cell ${hasMood ? "has-mood" : ""} ${isToday ? "is-today" : ""} ${isSelected ? "is-selected" : ""}"
                                    data-cal-date="${cell.iso}"
                                    title="${storage.escapeHTML(titleText)}"
                                    aria-label="${storage.escapeHTML(titleText)}"
                                    ${accentStyle}
                                >
                                    <span class="cal-day-num">${cell.day}</span>
                                    ${hasMood ? `<span class="cal-day-icon" aria-hidden="true">${cell.latestMood.icon}</span>` : ""}
                                </button>
                            `;
                        }).join("")}
                    </div>
                </section>

                <section class="mood-card" aria-label="Mood summary chart">
                    <h3 class="mood-card-title">Mood Summary</h3>
                    ${state.entries.length === 0
                        ? `<p class="mood-chart-empty">Log a few moods to see your emotional tapestry take shape.</p>`
                        : `<div class="mood-chart">
                            ${stats.map((item) => {
                                const widthPct = Math.round((item.count / maxCount) * 100);
                                return `
                                    <div class="chart-row">
                                        <span class="chart-label">${item.icon} ${storage.escapeHTML(item.label)}</span>
                                        <div class="chart-track" aria-hidden="true">
                                            <div class="chart-fill" style="width: ${item.count > 0 ? Math.max(widthPct, 6) : 0}%; background: ${item.color}"></div>
                                        </div>
                                        <span class="chart-value">${item.count} (${item.percent}%)</span>
                                    </div>
                                `;
                            }).join("")}
                        </div>`
                    }
                </section>
            </div>
        `;

        const prevBtn = document.getElementById("moodCalPrev");
        const nextBtn = document.getElementById("moodCalNext");
        if (prevBtn) {
            prevBtn.addEventListener("click", () => {
                state.calendarMonth -= 1;
                if (state.calendarMonth < 0) {
                    state.calendarMonth = 11;
                    state.calendarYear -= 1;
                }
                renderInsights();
            });
        }
        if (nextBtn) {
            nextBtn.addEventListener("click", () => {
                state.calendarMonth += 1;
                if (state.calendarMonth > 11) {
                    state.calendarMonth = 0;
                    state.calendarYear += 1;
                }
                renderInsights();
            });
        }
        host.querySelectorAll("[data-cal-date]").forEach((btn) => {
            btn.addEventListener("click", () => {
                const dateVal = btn.dataset.calDate;
                state.filterDate = state.filterDate === dateVal ? "" : dateVal;
                renderInsights();
                renderHistory();
            });
        });
    }

    function bindHistoryClearFilter() {
        const btn = document.getElementById("clearMoodDateFilter");
        if (btn) {
            btn.addEventListener("click", () => {
                state.filterDate = "";
                renderInsights();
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
        renderInsights();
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
        updateMoodRecord,
        deleteMoodRecord,
        computeMoodStats,
        buildCalendarMonth,
        getEntries,
        renderInsights,
        renderHistory,
        init
    };

    root.VintageDiary = root.VintageDiary || {};
    root.VintageDiary.moods = api;

    if (typeof module !== "undefined" && module.exports) {
        module.exports = api;
    }
})(typeof window !== "undefined" ? window : globalThis);
