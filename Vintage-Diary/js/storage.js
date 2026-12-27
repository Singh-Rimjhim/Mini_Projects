(function (root) {
    "use strict";

    const MONTHS = [
        "January", "February", "March", "April", "May", "June",
        "July", "August", "September", "October", "November", "December"
    ];

    function generateId(prefix) {
        const safePrefix = prefix || "item";
        if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
            return `${safePrefix}-${crypto.randomUUID()}`;
        }
        return `${safePrefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    }

    function getTodayISO(dateObj) {
        const d = dateObj ? new Date(dateObj) : new Date();
        const year = d.getFullYear();
        const month = String(d.getMonth() + 1).padStart(2, "0");
        const day = String(d.getDate()).padStart(2, "0");
        return `${year}-${month}-${day}`;
    }

    function formatDisplayDate(input) {
        if (!input) {
            return formatDisplayDate(new Date());
        }
        let d;
        if (typeof input === "string" && /^\d{4}-\d{2}-\d{2}$/.test(input)) {
            const parts = input.split("-").map(Number);
            d = new Date(parts[0], parts[1] - 1, parts[2]);
        } else {
            d = new Date(input);
        }
        if (Number.isNaN(d.getTime())) {
            return String(input);
        }
        return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
    }

    function formatTime(input) {
        const d = input ? new Date(input) : new Date();
        if (Number.isNaN(d.getTime())) {
            return "";
        }
        return d.toLocaleTimeString("en-IN", {
            hour: "2-digit",
            minute: "2-digit",
            hour12: true
        });
    }

    function parseDateToISO(input) {
        if (!input) {
            return getTodayISO();
        }
        if (typeof input === "string" && /^\d{4}-\d{2}-\d{2}$/.test(input)) {
            return input;
        }
        const parsed = new Date(input);
        if (!Number.isNaN(parsed.getTime())) {
            return getTodayISO(parsed);
        }
        return getTodayISO();
    }

    function escapeHTML(value) {
        return String(value ?? "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#39;");
    }

    function getStorageAdapter(customStorage) {
        if (customStorage) {
            return customStorage;
        }
        try {
            if (typeof window !== "undefined" && window.localStorage) {
                return window.localStorage;
            }
        } catch (_err) {
            return null;
        }
        return null;
    }

    function readJSON(key, fallback, customStorage) {
        const store = getStorageAdapter(customStorage);
        if (!store) {
            return { ok: false, value: fallback, error: "Browser storage is unavailable." };
        }
        try {
            const raw = store.getItem(key);
            if (raw === null || raw === undefined || raw === "") {
                return { ok: true, value: fallback, error: null };
            }
            const parsed = JSON.parse(raw);
            return { ok: true, value: parsed, error: null };
        } catch (err) {
            return {
                ok: false,
                value: fallback,
                error: err && err.message ? `Could not read saved data: ${err.message}` : "Could not read saved data."
            };
        }
    }

    function writeJSON(key, value, customStorage) {
        const store = getStorageAdapter(customStorage);
        if (!store) {
            return { ok: false, error: "Browser storage is unavailable. Changes could not be saved." };
        }
        try {
            store.setItem(key, JSON.stringify(value));
            return { ok: true, error: null };
        } catch (err) {
            const isQuota = Boolean(
                err && (
                    err.name === "QuotaExceededError" ||
                    err.name === "NS_ERROR_DOM_QUOTA_REACHED" ||
                    err.code === 22 ||
                    err.code === 1014
                )
            );
            return {
                ok: false,
                quotaExceeded: isQuota,
                error: isQuota
                    ? "Storage is full. Please remove a few large memories or use smaller photos."
                    : "Unable to save changes to browser storage."
            };
        }
    }

    function getStorageUsageBytes(customStorage) {
        const store = getStorageAdapter(customStorage);
        if (!store) {
            return 0;
        }
        let total = 0;
        try {
            for (let i = 0; i < store.length; i++) {
                const key = store.key(i);
                const val = store.getItem(key) || "";
                total += (key.length + val.length) * 2;
            }
        } catch (_err) {
            return 0;
        }
        return total;
    }

    function showToast(message, type) {
        if (typeof document === "undefined") {
            return;
        }
        let container = document.getElementById("toastContainer");
        if (!container) {
            container = document.createElement("div");
            container.id = "toastContainer";
            container.className = "toast-container";
            container.setAttribute("aria-live", "polite");
            container.setAttribute("aria-atomic", "true");
            document.body.appendChild(container);
        }
        const toast = document.createElement("div");
        toast.className = `toast toast-${type || "info"}`;
        toast.setAttribute("role", type === "error" ? "alert" : "status");
        toast.textContent = message;
        container.appendChild(toast);

        setTimeout(() => {
            toast.classList.add("toast-visible");
        }, 10);

        setTimeout(() => {
            toast.classList.remove("toast-visible");
            setTimeout(() => toast.remove(), 300);
        }, 3200);
    }

    const api = {
        generateId,
        getTodayISO,
        formatDisplayDate,
        formatTime,
        parseDateToISO,
        escapeHTML,
        readJSON,
        writeJSON,
        getStorageUsageBytes,
        showToast
    };

    root.VintageDiary = root.VintageDiary || {};
    root.VintageDiary.storage = api;

    if (typeof module !== "undefined" && module.exports) {
        module.exports = api;
    }
})(typeof window !== "undefined" ? window : globalThis);
