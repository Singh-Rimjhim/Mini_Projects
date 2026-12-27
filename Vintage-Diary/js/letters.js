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
    }

    const api = {
        STORAGE_KEY,
        MAX_TITLE_LENGTH,
        MAX_BODY_LENGTH,
        init
    };

    root.VintageDiary = root.VintageDiary || {};
    root.VintageDiary.letters = api;

    if (typeof module !== "undefined" && module.exports) {
        module.exports = api;
    }
})(typeof window !== "undefined" ? window : globalThis);
