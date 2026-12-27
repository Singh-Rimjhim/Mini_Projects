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

    function loadPrefs() {
        const storage = getStorage();
        const res = storage.readJSON(PREFS_KEY, null);
        if (res.ok && res.value && typeof res.value === "object") {
            if (typeof res.value.volume === "number" && res.value.volume >= 0 && res.value.volume <= 1) {
                state.volume = res.value.volume;
            }
            if (typeof res.value.muted === "boolean") {
                state.muted = res.value.muted;
            }
            if (typeof res.value.fontSize === "number" && res.value.fontSize >= 18 && res.value.fontSize <= 40) {
                state.fontSize = res.value.fontSize;
            }
        }
    }

    function savePrefs() {
        const storage = getStorage();
        storage.writeJSON(PREFS_KEY, {
            volume: state.volume,
            muted: state.muted,
            fontSize: state.fontSize
        });
    }

    function ensureAudioElement() {
        if (state.audioEl) return state.audioEl;
        if (typeof Audio === "undefined") return null;
        const el = new Audio();
        el.loop = true;
        el.preload = "metadata";
        el.addEventListener("error", () => {
            if (!state.isPlaying && getCurrentTrack().type !== "file") return;
            state.isPlaying = false;
            state.statusMessage = "Audio unavailable — switch track or upload audio";
            getStorage().showToast("This audio file is empty or unavailable. Try Soft Rain, Warm Fireplace, or upload your own audio.", "error");
            updatePlayerUI();
        });
        state.audioEl = el;
        return el;
    }

    function stopFileAudio() {
        if (state.audioEl) {
            try { state.audioEl.pause(); } catch (_err) { /* ignore */ }
        }
    }

    function applyVolume() {
        const effective = state.muted ? 0 : state.volume;
        if (state.audioEl) {
            state.audioEl.volume = effective;
        }
        if (state.activeGainNode && state.audioCtx) {
            state.activeGainNode.gain.setTargetAtTime(effective * 0.55, state.audioCtx.currentTime, 0.04);
        }
    }

    function playCurrentTrack() {
        const track = getCurrentTrack();
        if (!track) return;
        stopSynth();
        stopFileAudio();

        if (track.type === "synth") {
            const started = startSynthTrack(track.preset);
            if (!started.ok) {
                state.isPlaying = false;
                state.statusMessage = started.error;
                getStorage().showToast(started.error, "error");
            } else {
                state.isPlaying = true;
                state.statusMessage = "Playing";
            }
            updatePlayerUI();
            return;
        }

        const audio = ensureAudioElement();
        if (!audio) {
            state.isPlaying = false;
            state.statusMessage = "Audio playback unsupported";
            updatePlayerUI();
            return;
        }
        if (audio.getAttribute("data-src") !== track.src) {
            audio.src = track.src;
            audio.setAttribute("data-src", track.src);
        }
        audio.volume = state.muted ? 0 : state.volume;
        state.statusMessage = "Loading...";
        updatePlayerUI();

        const playPromise = audio.play();
        if (playPromise && typeof playPromise.then === "function") {
            playPromise.then(() => {
                state.isPlaying = true;
                state.statusMessage = "Playing";
                updatePlayerUI();
            }).catch(() => {
                state.isPlaying = false;
                state.statusMessage = "Audio unavailable — try next track or upload";
                getStorage().showToast("Could not play this audio file (it may be empty or missing). Try Soft Rain or upload your own file.", "error");
                updatePlayerUI();
            });
        } else {
            state.isPlaying = true;
            state.statusMessage = "Playing";
            updatePlayerUI();
        }
    }

    function pausePlayback() {
        stopSynth();
        stopFileAudio();
        state.isPlaying = false;
        state.statusMessage = "Paused";
        updatePlayerUI();
    }

    function togglePlay() {
        if (state.isPlaying) {
            pausePlayback();
        } else {
            playCurrentTrack();
        }
    }

    function nextTrack() {
        state.currentTrackIndex = (state.currentTrackIndex + 1) % state.tracks.length;
        state.statusMessage = "Ready";
        if (state.isPlaying) {
            playCurrentTrack();
        } else {
            updatePlayerUI();
        }
    }

    function prevTrack() {
        state.currentTrackIndex = (state.currentTrackIndex - 1 + state.tracks.length) % state.tracks.length;
        state.statusMessage = "Ready";
        if (state.isPlaying) {
            playCurrentTrack();
        } else {
            updatePlayerUI();
        }
    }

    function setVolume(value) {
        const clamped = Math.max(0, Math.min(1, Number(value)));
        if (Number.isNaN(clamped)) return state.volume;
        state.volume = clamped;
        if (clamped > 0 && state.muted) {
            state.muted = false;
        }
        applyVolume();
        savePrefs();
        updatePlayerUI();
        return state.volume;
    }

    function toggleMute() {
        state.muted = !state.muted;
        applyVolume();
        savePrefs();
        updatePlayerUI();
        return state.muted;
    }

    function applyFontSize(sizePx) {
        const clamped = Math.max(18, Math.min(40, Math.round(Number(sizePx) || 26)));
        state.fontSize = clamped;
        if (typeof document !== "undefined") {
            const entryEl = document.getElementById("entry");
            const readout = document.getElementById("fontSizeReadout");
            if (entryEl) {
                entryEl.style.fontSize = `${clamped}px`;
            }
            if (readout) {
                readout.textContent = `${clamped}px`;
            }
        }
        savePrefs();
        return clamped;
    }

    function setFocusMode(enabled) {
        if (root.VintageDiary && root.VintageDiary.diaryApp) {
            root.VintageDiary.diaryApp.saveCurrentPage();
        }
        state.focusMode = Boolean(enabled);
        if (typeof document !== "undefined") {
            document.body.classList.toggle("focus-mode", state.focusMode);
            const btn = document.getElementById("toggleFocusMode");
            if (btn) {
                btn.setAttribute("aria-pressed", state.focusMode ? "true" : "false");
                btn.textContent = state.focusMode ? "✕ Exit Focus" : "✦ Focus Mode";
            }
            if (state.focusMode) {
                const entryEl = document.getElementById("entry");
                if (entryEl && typeof entryEl.focus === "function") {
                    entryEl.focus();
                }
            }
        }
        return state.focusMode;
    }

    function toggleFocusMode() {
        return setFocusMode(!state.focusMode);
    }

    function init() {
        if (typeof document === "undefined" || state.initialized) {
            return;
        }
        if (!document.getElementById("ambientPlayer")) {
            return;
        }
        state.initialized = true;
        loadPrefs();

        const playBtn = document.getElementById("ambientPlayBtn");
        const prevBtn = document.getElementById("ambientPrevBtn");
        const nextBtn = document.getElementById("ambientNextBtn");
        const volumeInput = document.getElementById("ambientVolume");
        const muteBtn = document.getElementById("ambientMuteBtn");
        const fileInput = document.getElementById("ambientFileInput");
        const focusBtn = document.getElementById("toggleFocusMode");
        const fontDecBtn = document.getElementById("fontDecreaseBtn");
        const fontIncBtn = document.getElementById("fontIncreaseBtn");

        if (playBtn) playBtn.addEventListener("click", togglePlay);
        if (prevBtn) prevBtn.addEventListener("click", prevTrack);
        if (nextBtn) nextBtn.addEventListener("click", nextTrack);
        if (muteBtn) muteBtn.addEventListener("click", toggleMute);
        if (focusBtn) focusBtn.addEventListener("click", toggleFocusMode);
        if (fontDecBtn) fontDecBtn.addEventListener("click", () => applyFontSize(state.fontSize - 2));
        if (fontIncBtn) fontIncBtn.addEventListener("click", () => applyFontSize(state.fontSize + 2));
        if (volumeInput) {
            volumeInput.addEventListener("input", () => {
                setVolume(Number(volumeInput.value) / 100);
            });
        }
        if (fileInput) {
            fileInput.addEventListener("change", () => {
                const file = fileInput.files && fileInput.files[0];
                if (!file) return;
                const added = addUserAudioFile(file);
                fileInput.value = "";
                if (added.ok && state.isPlaying) {
                    playCurrentTrack();
                }
            });
        }
        if (typeof document !== "undefined") {
            document.addEventListener("vintage:view-changed", (event) => {
                if (event.detail && event.detail.view !== "diary" && state.focusMode) {
                    setFocusMode(false);
                }
            });
            document.addEventListener("visibilitychange", () => {
                if (document.visibilityState === "hidden" && root.VintageDiary && root.VintageDiary.diaryApp) {
                    root.VintageDiary.diaryApp.saveCurrentPage();
                }
            });
            document.addEventListener("keydown", (event) => {
                if (event.key === "Escape" && state.focusMode) {
                    event.preventDefault();
                    setFocusMode(false);
                    return;
                }
                if (event.altKey && !event.ctrlKey && !event.metaKey) {
                    const key = event.key.toLowerCase();
                    if (key === "m") {
                        event.preventDefault();
                        togglePlay();
                    } else if (key === "f") {
                        event.preventDefault();
                        const diaryEl = document.getElementById("diary");
                        if (diaryEl && !diaryEl.classList.contains("hidden")) {
                            toggleFocusMode();
                        }
                    }
                }
            });
        }
        if (typeof window !== "undefined") {
            window.addEventListener("beforeunload", () => {
                if (root.VintageDiary && root.VintageDiary.diaryApp) {
                    root.VintageDiary.diaryApp.saveCurrentPage();
                }
                stopSynth();
                stopFileAudio();
                state.objectUrls.forEach((url) => {
                    try { URL.revokeObjectURL(url); } catch (_err) { /* ignore */ }
                });
            });
        }
        applyFontSize(state.fontSize);
        updatePlayerUI();
    }

    const api = {
        PREFS_KEY,
        DEFAULT_TRACKS,
        validateAudioFile,
        addUserAudioFile,
        getCurrentTrack,
        playCurrentTrack,
        pausePlayback,
        togglePlay,
        nextTrack,
        prevTrack,
        setVolume,
        toggleMute,
        applyFontSize,
        setFocusMode,
        toggleFocusMode,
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
