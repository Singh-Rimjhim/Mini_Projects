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

    const state = {
        entries: [],
        selectedMood: "",
        noteDraft: "",
        initialized: false
    };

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
                const check = validateMoodInput({
                    mood: state.selectedMood,
                    note: noteField ? noteField.value : ""
                });
                if (!check.ok) {
                    showMoodError(check.error);
                    return;
                }
                showMoodError("");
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

    function init() {
        if (typeof document === "undefined" || state.initialized) {
            return;
        }
        if (!document.getElementById("moodComposerHost")) {
            return;
        }
        state.initialized = true;
        renderComposer();
    }

    const api = {
        STORAGE_KEY,
        MAX_NOTE_LENGTH,
        MOOD_OPTIONS,
        getMoodMeta,
        validateMoodInput,
        init
    };

    root.VintageDiary = root.VintageDiary || {};
    root.VintageDiary.moods = api;

    if (typeof module !== "undefined" && module.exports) {
        module.exports = api;
    }
})(typeof window !== "undefined" ? window : globalThis);
