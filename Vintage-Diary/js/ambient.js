(function (root) {
    "use strict";

    const PREFS_KEY = "vintageDiaryAmbientPrefs";

    const DEFAULT_TRACKS = [
        {
            id: "synth-rain",
            title: "Soft Rain (Ambient)",
            type: "synth",
            preset: "rain"
        },
        {
            id: "synth-fireplace",
            title: "Warm Fireplace (Ambient)",
            type: "synth",
            preset: "fireplace"
        },
        {
            id: "synth-library",
            title: "Evening Library (Ambient)",
            type: "synth",
            preset: "library"
        },
        {
            id: "local-bg",
            title: "Diary Theme (background-music.mp3)",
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

    function ensureAudioContext() {
        if (state.audioCtx) return state.audioCtx;
        const AudioCtx = (typeof window !== "undefined") && (window.AudioContext || window.webkitAudioContext);
        if (!AudioCtx) return null;
        state.audioCtx = new AudioCtx();
        return state.audioCtx;
    }

    function createNoiseBuffer(ctx, kind) {
        const length = ctx.sampleRate * 3;
        const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        if (kind === "brown") {
            let last = 0;
            for (let i = 0; i < length; i++) {
                const white = Math.random() * 2 - 1;
                data[i] = (last + 0.02 * white) / 1.02;
                last = data[i];
                data[i] *= 2.8;
            }
        } else {
            let b0 = 0, b1 = 0, b2 = 0;
            for (let i = 0; i < length; i++) {
                const white = Math.random() * 2 - 1;
                b0 = 0.997 * b0 + white * 0.029;
                b1 = 0.985 * b1 + white * 0.032;
                b2 = 0.950 * b2 + white * 0.048;
                data[i] = (b0 + b1 + b2 + white * 0.18) * 0.55;
            }
        }
        return buffer;
    }

    function startSynthTrack(preset) {
        const ctx = ensureAudioContext();
        if (!ctx) {
            return { ok: false, error: "Web Audio API is not supported in this browser." };
        }
        if (ctx.state === "suspended" && typeof ctx.resume === "function") {
            ctx.resume().catch(() => {});
        }
        stopSynth();

        const gainNode = ctx.createGain();
        gainNode.gain.value = state.muted ? 0 : state.volume * 0.55;
        gainNode.connect(ctx.destination);
        state.activeGainNode = gainNode;

        const source = ctx.createBufferSource();
        source.buffer = createNoiseBuffer(ctx, preset === "rain" ? "pink" : "brown");
        source.loop = true;

        const filter = ctx.createBiquadFilter();
        if (preset === "rain") {
            filter.type = "bandpass";
            filter.frequency.value = 1150;
            filter.Q.value = 0.55;
        } else if (preset === "fireplace") {
            filter.type = "lowpass";
            filter.frequency.value = 340;
            filter.Q.value = 0.9;
        } else {
            filter.type = "lowpass";
            filter.frequency.value = 220;
            filter.Q.value = 0.7;
        }

        source.connect(filter);
        filter.connect(gainNode);
        source.start();

        let crackleTimer = null;
        if (preset === "fireplace") {
            crackleTimer = setInterval(() => {
                if (!state.isPlaying || !state.audioCtx) return;
                if (Math.random() < 0.45) {
                    const osc = ctx.createOscillator();
                    const g = ctx.createGain();
                    osc.type = "triangle";
                    osc.frequency.value = 900 + Math.random() * 1400;
                    g.gain.setValueAtTime(0.03 * (state.muted ? 0 : state.volume), ctx.currentTime);
                    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.04);
                    osc.connect(g);
                    g.connect(ctx.destination);
                    osc.start();
                    osc.stop(ctx.currentTime + 0.045);
                }
            }, 320);
        }

        state.activeSynthCleanup = () => {
            if (crackleTimer) clearInterval(crackleTimer);
            try { source.stop(); } catch (_err) { /* already stopped */ }
            try { source.disconnect(); } catch (_err) { /* ignore */ }
            try { filter.disconnect(); } catch (_err) { /* ignore */ }
            try { gainNode.disconnect(); } catch (_err) { /* ignore */ }
            state.activeGainNode = null;
        };
        return { ok: true, error: null };
    }

    function stopSynth() {
        if (state.activeSynthCleanup) {
            state.activeSynthCleanup();
            state.activeSynthCleanup = null;
        }
    }

    function validateAudioFile(file) {
        if (!file) {
            return { ok: false, error: "Please select an audio file." };
        }
        const looksAudio = (file.type && file.type.startsWith("audio/")) || /\.(mp3|wav|ogg|m4a|flac|aac)$/i.test(file.name || "");
        if (!looksAudio) {
            return { ok: false, error: "Unsupported file type. Please choose an MP3, WAV, OGG, or M4A audio file." };
        }
        if (file.size <= 0) {
            return { ok: false, error: "The selected audio file is empty." };
        }
        return { ok: true, error: null };
    }

    function addUserAudioFile(file) {
        const storage = getStorage();
        const check = validateAudioFile(file);
        if (!check.ok) {
            state.statusMessage = check.error;
            storage.showToast(check.error, "error");
            updatePlayerUI();
            return check;
        }
        const url = URL.createObjectURL(file);
        state.objectUrls.push(url);
        const cleanTitle = (file.name || "Custom Audio").replace(/\.[^.]+$/, "");
        state.tracks.push({
            id: storage.generateId("audio"),
            title: `${cleanTitle} (Local)`,
            type: "file",
            src: url,
            isObjectUrl: true
        });
        state.currentTrackIndex = state.tracks.length - 1;
        state.statusMessage = "Custom track loaded";
        storage.showToast(`Added "${cleanTitle}" to the player.`, "success");
        updatePlayerUI();
        return { ok: true, error: null };
    }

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
        validateAudioFile,
        addUserAudioFile,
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
