(function (root) {
    "use strict";

    const STORAGE_KEY = "vintageDiaryScrapbook";
    const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
    const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB upload ceiling before compression
    const MAX_CAPTION_LENGTH = 160;

    function getStorage() {
        if (root.VintageDiary && root.VintageDiary.storage) {
            return root.VintageDiary.storage;
        }
        if (typeof require === "function") {
            return require("./storage.js");
        }
        throw new Error("VintageDiary storage module is required.");
    }

    function validateImageFile(file) {
        if (!file) {
            return { ok: false, error: "Please choose an image file to upload." };
        }
        if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
            return {
                ok: false,
                error: "Unsupported image format. Please choose a JPG, PNG, WebP, or GIF image."
            };
        }
        if (file.size <= 0) {
            return { ok: false, error: "The selected image file appears to be empty." };
        }
        if (file.size > MAX_IMAGE_BYTES) {
            return {
                ok: false,
                error: "Image is too large (max 5 MB). Please choose a smaller photo."
            };
        }
        return { ok: true, error: null };
    }

    function validateMemoryInput(input) {
        const imageData = input && typeof input.imageData === "string" ? input.imageData.trim() : "";
        const caption = input && typeof input.caption === "string" ? input.caption.trim() : "";
        const date = input && typeof input.date === "string" ? input.date.trim() : "";

        if (!imageData || !imageData.startsWith("data:image/")) {
            return { ok: false, error: "Please upload a valid image before saving." };
        }
        if (caption.length > MAX_CAPTION_LENGTH) {
            return {
                ok: false,
                error: `Caption must be ${MAX_CAPTION_LENGTH} characters or fewer.`
            };
        }
        if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
            return { ok: false, error: "Please select a valid memory date." };
        }
        return { ok: true, error: null };
    }

    function normalizeMemory(raw) {
        const storage = getStorage();
        const fallbackDate = storage.getTodayISO();
        return {
            id: raw && raw.id ? String(raw.id) : storage.generateId("mem"),
            imageData: raw && typeof raw.imageData === "string" ? raw.imageData : "",
            caption: raw && typeof raw.caption === "string" ? raw.caption.trim() : "",
            date: raw && /^\d{4}-\d{2}-\d{2}$/.test(raw.date || "") ? raw.date : fallbackDate,
            favorite: Boolean(raw && raw.favorite),
            createdAt: raw && raw.createdAt ? raw.createdAt : new Date().toISOString(),
            updatedAt: raw && raw.updatedAt ? raw.updatedAt : new Date().toISOString()
        };
    }

    function createMemoryRecord(input) {
        const validation = validateMemoryInput(input);
        if (!validation.ok) {
            return { ok: false, error: validation.error, record: null };
        }
        const storage = getStorage();
        const now = new Date().toISOString();
        const record = normalizeMemory({
            id: storage.generateId("mem"),
            imageData: input.imageData.trim(),
            caption: (input.caption || "").trim(),
            date: input.date || storage.getTodayISO(),
            favorite: Boolean(input.favorite),
            createdAt: now,
            updatedAt: now
        });
        return { ok: true, error: null, record };
    }

    const state = {
        memories: [],
        pendingImageData: "",
        pendingFileName: "",
        editingId: null,
        initialized: false
    };

    function showFormError(message) {
        const el = document.getElementById("scrapbookError");
        if (!el) return;
        if (message) {
            el.textContent = message;
            el.classList.remove("hidden");
        } else {
            el.textContent = "";
            el.classList.add("hidden");
        }
    }

    const MAX_DIMENSION = 800;
    const JPEG_QUALITY = 0.78;

    function compressDataUrl(dataUrl, mimeType, callback) {
        if (typeof Image === "undefined" || typeof document === "undefined") {
            callback(null, dataUrl);
            return;
        }
        // Keep animated GIFs as-is when reasonably sized
        if (mimeType === "image/gif" && dataUrl.length < 350000) {
            callback(null, dataUrl);
            return;
        }
        const img = new Image();
        img.onload = () => {
            try {
                let width = img.naturalWidth || img.width;
                let height = img.naturalHeight || img.height;
                if (width > MAX_DIMENSION || height > MAX_DIMENSION) {
                    const ratio = Math.min(MAX_DIMENSION / width, MAX_DIMENSION / height);
                    width = Math.max(1, Math.round(width * ratio));
                    height = Math.max(1, Math.round(height * ratio));
                }
                const canvas = document.createElement("canvas");
                canvas.width = width;
                canvas.height = height;
                const ctx = canvas.getContext("2d");
                if (!ctx) {
                    callback(null, dataUrl);
                    return;
                }
                ctx.fillStyle = "#fbf5e9";
                ctx.fillRect(0, 0, width, height);
                ctx.drawImage(img, 0, 0, width, height);
                const compressed = canvas.toDataURL("image/jpeg", JPEG_QUALITY);
                callback(null, compressed.length < dataUrl.length ? compressed : dataUrl);
            } catch (_err) {
                callback(null, dataUrl);
            }
        };
        img.onerror = () => {
            callback("Could not decode the selected image. Please try another file.", null);
        };
        img.src = dataUrl;
    }

    function readAndCompressImage(file, callback) {
        const validation = validateImageFile(file);
        if (!validation.ok) {
            callback(validation.error, null);
            return;
        }
        const reader = new FileReader();
        reader.onload = () => {
            const rawData = typeof reader.result === "string" ? reader.result : "";
            if (!rawData.startsWith("data:image/")) {
                callback("The selected file could not be read as an image.", null);
                return;
            }
            compressDataUrl(rawData, file.type, callback);
        };
        reader.onerror = () => {
            callback("Failed to read the selected image file.", null);
        };
        reader.readAsDataURL(file);
    }

    function updatePreview() {
        if (typeof document === "undefined") return;
        const storage = getStorage();
        const imgEl = document.getElementById("memoryPreviewImg");
        const placeholderEl = document.getElementById("memoryPreviewPlaceholder");
        const captionEl = document.getElementById("memoryPreviewCaption");
        const dateEl = document.getElementById("memoryPreviewDate");
        const captionInput = document.getElementById("memoryCaption");
        const dateInput = document.getElementById("memoryDate");

        if (imgEl && placeholderEl) {
            if (state.pendingImageData) {
                imgEl.src = state.pendingImageData;
                imgEl.classList.remove("hidden");
                placeholderEl.classList.add("hidden");
            } else {
                imgEl.removeAttribute("src");
                imgEl.classList.add("hidden");
                placeholderEl.classList.remove("hidden");
            }
        }
        if (captionEl) {
            const text = captionInput && captionInput.value.trim();
            captionEl.textContent = text || "A cherished moment...";
        }
        if (dateEl) {
            const dateVal = (dateInput && dateInput.value) || storage.getTodayISO();
            dateEl.textContent = storage.formatDisplayDate(dateVal);
        }
    }

    function resetForm() {
        const storage = getStorage();
        const fileInput = document.getElementById("memoryImage");
        const captionInput = document.getElementById("memoryCaption");
        const dateInput = document.getElementById("memoryDate");
        state.pendingImageData = "";
        state.pendingFileName = "";
        if (fileInput) fileInput.value = "";
        if (captionInput) captionInput.value = "";
        if (dateInput) dateInput.value = storage.getTodayISO();
        showFormError("");
        updatePreview();
    }

    function updateMemoryRecord(memories, id, patch) {
        const index = memories.findIndex((item) => item.id === id);
        if (index === -1) {
            return { ok: false, error: "Memory not found.", memories };
        }
        const current = memories[index];
        const nextCaption = patch.caption !== undefined ? String(patch.caption).trim() : current.caption;
        const nextDate = patch.date !== undefined ? String(patch.date).trim() : current.date;
        const check = validateMemoryInput({
            imageData: current.imageData,
            caption: nextCaption,
            date: nextDate
        });
        if (!check.ok) {
            return { ok: false, error: check.error, memories };
        }
        const updated = {
            ...current,
            caption: nextCaption,
            date: nextDate || current.date,
            updatedAt: new Date().toISOString()
        };
        const nextList = memories.slice();
        nextList[index] = updated;
        return { ok: true, error: null, memories: nextList, record: updated };
    }

    function deleteMemoryRecord(memories, id) {
        const index = memories.findIndex((item) => item.id === id);
        if (index === -1) {
            return { ok: false, error: "Memory not found.", memories };
        }
        const nextList = memories.filter((item) => item.id !== id);
        return { ok: true, error: null, memories: nextList };
    }

    function loadMemories() {
        const storage = getStorage();
        const res = storage.readJSON(STORAGE_KEY, []);
        if (!res.ok) {
            storage.showToast(res.error, "error");
            return;
        }
        if (Array.isArray(res.value)) {
            state.memories = res.value.map(normalizeMemory).filter((m) => m.imageData.startsWith("data:image/"));
        }
    }

    function persistMemories(nextList) {
        const storage = getStorage();
        const res = storage.writeJSON(STORAGE_KEY, nextList);
        if (!res.ok) {
            storage.showToast(res.error, "error");
            showFormError(res.error);
            return res;
        }
        state.memories = nextList;
        return res;
    }

    function getMemories() {
        return state.memories.slice();
    }

    function updateMemoryFavorite(id, isFavorite) {
        const index = state.memories.findIndex((item) => item.id === id);
        if (index === -1) {
            return { ok: false, error: "Memory not found." };
        }
        const nextList = state.memories.slice();
        nextList[index] = {
            ...nextList[index],
            favorite: Boolean(isFavorite),
            updatedAt: new Date().toISOString()
        };
        const saved = persistMemories(nextList);
        if (!saved.ok) {
            return saved;
        }
        renderGallery();
        return { ok: true, record: nextList[index] };
    }

    function updateScrapbookCount() {
        if (typeof document === "undefined") return;
        const countEl = document.getElementById("scrapbookCount");
        if (!countEl) return;
        const n = state.memories.length;
        countEl.textContent = n === 1 ? "1 saved memory" : `${n} saved memories`;
    }

    function renderGallery() {
        if (typeof document === "undefined") return;
        const gallery = document.getElementById("scrapbookGallery");
        if (!gallery) return;
        const storage = getStorage();
        updateScrapbookCount();

        if (state.memories.length === 0) {
            gallery.innerHTML = `<p class="scrapbook-empty">Your beautiful memories will live here... Upload a photo above to begin.</p>`;
            return;
        }

        const sorted = [...state.memories].sort((a, b) => (b.date || "").localeCompare(a.date || ""));
        gallery.innerHTML = sorted.map((memory) => {
            const safeCaption = storage.escapeHTML(memory.caption || "Untitled memory");
            const rawCaption = storage.escapeHTML(memory.caption || "");
            const safeDate = storage.escapeHTML(storage.formatDisplayDate(memory.date));
            const safeIso = storage.escapeHTML(memory.date || storage.getTodayISO());
            const safeId = storage.escapeHTML(memory.id);
            const safeSrc = memory.imageData && memory.imageData.startsWith("data:image/") ? memory.imageData : "";
            const isEditing = state.editingId === memory.id;

            if (isEditing) {
                return `
                    <article class="polaroid-card polaroid-editing" data-memory-id="${safeId}">
                        <span class="polaroid-tape" aria-hidden="true"></span>
                        <div class="polaroid-photo-frame">
                            <img src="${safeSrc}" alt="${safeCaption}" loading="lazy">
                        </div>
                        <form class="polaroid-edit-form" data-edit-memory-id="${safeId}">
                            <label class="field-label" for="edit-caption-${safeId}">Caption</label>
                            <input type="text" id="edit-caption-${safeId}" name="caption" maxlength="${MAX_CAPTION_LENGTH}" value="${rawCaption}" placeholder="Update caption...">
                            <label class="field-label" for="edit-date-${safeId}">Date</label>
                            <input type="date" id="edit-date-${safeId}" name="date" value="${safeIso}">
                            <div class="polaroid-edit-actions">
                                <button type="submit" class="btn-primary btn-sm">Save</button>
                                <button type="button" class="btn-secondary btn-sm" data-action="cancel-edit">Cancel</button>
                            </div>
                        </form>
                    </article>
                `;
            }

            return `
                <article class="polaroid-card" data-memory-id="${safeId}">
                    <span class="polaroid-tape" aria-hidden="true"></span>
                    <div class="polaroid-photo-frame">
                        <img src="${safeSrc}" alt="${safeCaption}" loading="lazy">
                    </div>
                    <p class="polaroid-caption">${safeCaption}</p>
                    <div class="polaroid-card-meta">
                        <span class="polaroid-date">${safeDate}</span>
                        <div class="polaroid-card-actions">
                            <button type="button" class="icon-btn fav-heart-btn ${memory.favorite ? "is-favorite" : ""}" data-action="toggle-fav-memory" data-id="${safeId}" aria-label="${memory.favorite ? "Remove memory from favorites" : "Add memory to favorites"}" aria-pressed="${memory.favorite ? "true" : "false"}" title="${memory.favorite ? "Unfavorite" : "Favorite"}">${memory.favorite ? "♥" : "♡"}</button>
                            <button type="button" class="icon-btn" data-action="edit-memory" data-id="${safeId}" aria-label="Edit memory caption and date" title="Edit">✎</button>
                            <button type="button" class="icon-btn icon-btn-danger" data-action="delete-memory" data-id="${safeId}" aria-label="Delete memory" title="Delete">🗑</button>
                        </div>
                    </div>
                </article>
            `;
        }).join("");

        bindGalleryEvents(gallery);
    }

    function bindGalleryEvents(gallery) {
        const storage = getStorage();
        gallery.querySelectorAll("[data-action='toggle-fav-memory']").forEach((btn) => {
            btn.addEventListener("click", () => {
                const id = btn.dataset.id;
                if (root.VintageDiary && root.VintageDiary.favorites) {
                    root.VintageDiary.favorites.toggleMemoryFavorite(id);
                } else {
                    const current = state.memories.find((m) => m.id === id);
                    if (current) updateMemoryFavorite(id, !current.favorite);
                }
            });
        });
        gallery.querySelectorAll("[data-action='edit-memory']").forEach((btn) => {
            btn.addEventListener("click", () => {
                state.editingId = btn.dataset.id;
                renderGallery();
            });
        });
        gallery.querySelectorAll("[data-action='cancel-edit']").forEach((btn) => {
            btn.addEventListener("click", () => {
                state.editingId = null;
                renderGallery();
            });
        });
        gallery.querySelectorAll(".polaroid-edit-form").forEach((editForm) => {
            editForm.addEventListener("submit", (event) => {
                event.preventDefault();
                const id = editForm.dataset.editMemoryId;
                const captionField = editForm.querySelector("input[name='caption']");
                const dateField = editForm.querySelector("input[name='date']");
                const result = updateMemoryRecord(state.memories, id, {
                    caption: captionField ? captionField.value : "",
                    date: dateField ? dateField.value : ""
                });
                if (!result.ok) {
                    storage.showToast(result.error, "error");
                    return;
                }
                const saved = persistMemories(result.memories);
                if (!saved.ok) {
                    return;
                }
                state.editingId = null;
                renderGallery();
                storage.showToast("Memory updated.", "success");
            });
        });
        gallery.querySelectorAll("[data-action='delete-memory']").forEach((btn) => {
            btn.addEventListener("click", () => {
                const id = btn.dataset.id;
                if (typeof confirm === "function" && !confirm("Delete this scrapbook memory? This cannot be undone.")) {
                    return;
                }
                const result = deleteMemoryRecord(state.memories, id);
                if (!result.ok) {
                    storage.showToast(result.error, "error");
                    return;
                }
                const saved = persistMemories(result.memories);
                if (!saved.ok) {
                    return;
                }
                renderGallery();
                storage.showToast("Memory removed from your scrapbook.", "info");
                if (typeof document !== "undefined") {
                    document.dispatchEvent(new CustomEvent("vintage:data-changed", { detail: { source: "scrapbook" } }));
                }
            });
        });
    }

    function init() {
        if (typeof document === "undefined" || state.initialized) {
            return;
        }
        const form = document.getElementById("scrapbookForm");
        const dateInput = document.getElementById("memoryDate");
        const captionInput = document.getElementById("memoryCaption");
        const clearBtn = document.getElementById("clearMemoryBtn");
        if (!form) {
            return;
        }
        state.initialized = true;
        const storage = getStorage();
        if (dateInput && !dateInput.value) {
            dateInput.value = storage.getTodayISO();
        }
        const fileInput = document.getElementById("memoryImage");
        if (fileInput) {
            fileInput.addEventListener("change", () => {
                const file = fileInput.files && fileInput.files[0];
                if (!file) {
                    state.pendingImageData = "";
                    updatePreview();
                    return;
                }
                showFormError("");
                readAndCompressImage(file, (error, dataUrl) => {
                    if (error) {
                        showFormError(error);
                        state.pendingImageData = "";
                        fileInput.value = "";
                        updatePreview();
                        return;
                    }
                    state.pendingFileName = file.name;
                    state.pendingImageData = dataUrl;
                    updatePreview();
                });
            });
        }
        if (captionInput) {
            captionInput.addEventListener("input", updatePreview);
        }
        if (dateInput) {
            dateInput.addEventListener("change", updatePreview);
        }
        if (clearBtn) {
            clearBtn.addEventListener("click", resetForm);
        }
        form.addEventListener("submit", (event) => {
            event.preventDefault();
            const created = createMemoryRecord({
                imageData: state.pendingImageData,
                caption: captionInput ? captionInput.value : "",
                date: dateInput ? dateInput.value : ""
            });
            if (!created.ok) {
                showFormError(created.error);
                return;
            }
            showFormError("");
            const nextList = [created.record, ...state.memories];
            const saved = persistMemories(nextList);
            if (!saved.ok) {
                return;
            }
            renderGallery();
            resetForm();
            storage.showToast("Memory saved to your scrapbook.", "success");
            document.dispatchEvent(new CustomEvent("vintage:data-changed", { detail: { source: "scrapbook" } }));
        });
        loadMemories();
        renderGallery();
        updatePreview();
    }

    const api = {
        STORAGE_KEY,
        ALLOWED_IMAGE_TYPES,
        MAX_IMAGE_BYTES,
        MAX_CAPTION_LENGTH,
        validateImageFile,
        validateMemoryInput,
        normalizeMemory,
        createMemoryRecord,
        updateMemoryRecord,
        deleteMemoryRecord,
        getMemories,
        updateMemoryFavorite,
        renderGallery,
        init
    };

    root.VintageDiary = root.VintageDiary || {};
    root.VintageDiary.scrapbook = api;

    if (typeof module !== "undefined" && module.exports) {
        module.exports = api;
    }
})(typeof window !== "undefined" ? window : globalThis);
