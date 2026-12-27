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

    function init() {
        if (typeof document === "undefined" || state.initialized) {
            return;
        }
        const form = document.getElementById("scrapbookForm");
        const dateInput = document.getElementById("memoryDate");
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
                const result = validateImageFile(file);
                if (!result.ok) {
                    showFormError(result.error);
                    fileInput.value = "";
                    return;
                }
                showFormError("");
                state.pendingFileName = file.name;
            });
        }
        form.addEventListener("submit", (event) => {
            event.preventDefault();
            const captionInput = document.getElementById("memoryCaption");
            const check = validateMemoryInput({
                imageData: state.pendingImageData,
                caption: captionInput ? captionInput.value : "",
                date: dateInput ? dateInput.value : ""
            });
            if (!check.ok) {
                showFormError(check.error);
                return;
            }
            showFormError("");
        });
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
        init
    };

    root.VintageDiary = root.VintageDiary || {};
    root.VintageDiary.scrapbook = api;

    if (typeof module !== "undefined" && module.exports) {
        module.exports = api;
    }
})(typeof window !== "undefined" ? window : globalThis);
