(function (root) {
    "use strict";

    const PREFS_KEY = "vintageDiaryAmbientPrefs";

    const DEFAULT_TRACKS = [
        {
            id: "local-bg",
            title: "Diary Theme (assets/background-music.mp3)",
            type: "file",
            src: "assets/background-music.mp3"
        }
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

    const state = {
        tracks: DEFAULT_TRACKS.slice(),
        currentTrackIndex: 0,
        isPlaying: false,
        volume: 0.45,
        muted: false,
        focusMode: false,
        fontSize: 26,
        statusMessage: "",
        audioEl: null,
        audioCtx: null,
        activeSynthCleanup: null,
        activeGainNode: null,
        objectUrls: [],
        initialized: false
    };

    function getCurrentTrack() {
        return state.tracks[state.currentTrackIndex] || state.tracks[0];
    }

    function updatePlayerUI() {
        if (typeof document === "undefined") return;
        const track = getCurrentTrack();
        const titleEl = document.getElementById("ambientTrackTitle");
        const statusEl = document.getElementById("ambientStatus");
        const playBtn = document.getElementById("ambientPlayBtn");
        const volumeInput = document.getElementById("ambientVolume");
        const muteBtn = document.getElementById("ambientMuteBtn");

        if (titleEl && track) {
            titleEl.textContent = track.title;
        }
        if (statusEl) {
            statusEl.textContent = state.statusMessage || (state.isPlaying ? "Playing" : "Paused");
        }
        if (playBtn) {
            playBtn.textContent = state.isPlaying ? "❚❚" : "▶";
            playBtn.setAttribute("aria-label", state.isPlaying ? "Pause ambient audio" : "Play ambient audio");
            playBtn.setAttribute("aria-pressed", state.isPlaying ? "true" : "false");
        }
        if (volumeInput) {
            volumeInput.value = String(Math.round(state.volume * 100));
        }
        if (muteBtn) {
            muteBtn.textContent = state.muted || state.volume === 0 ? "🔇" : "🔊";
            muteBtn.setAttribute("aria-label", state.muted ? "Unmute audio" : "Mute audio");
        }
    }

    function init() {
        if (typeof document === "undefined" || state.initialized) {
            return;
        }
        if (!document.getElementById("ambientPlayer")) {
            return;
        }
        state.initialized = true;
        updatePlayerUI();
    }

    const api = {
        PREFS_KEY,
        DEFAULT_TRACKS,
        getCurrentTrack,
        getState: () => ({
            currentTrackIndex: state.currentTrackIndex,
            isPlaying: state.isPlaying,
            volume: state.volume,
            muted: state.muted,
            focusMode: state.focusMode,
            fontSize: state.fontSize,
            trackCount: state.tracks.length
        }),
        init
    };

    root.VintageDiary = root.VintageDiary || {};
    root.VintageDiary.ambient = api;

    if (typeof module !== "undefined" && module.exports) {
        module.exports = api;
    }
})(typeof window !== "undefined" ? window : globalThis);
