"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");

const storage = require("../js/storage.js");
const scrapbook = require("../js/scrapbook.js");
const moods = require("../js/moods.js");
const library = require("../js/library.js");
const letters = require("../js/letters.js");
const ambient = require("../js/ambient.js");
const favorites = require("../js/favorites.js");

function createMemoryStorage(initial = {}) {
    const map = new Map(Object.entries(initial));
    return {
        get length() { return map.size; },
        key(i) { return Array.from(map.keys())[i] || null; },
        getItem(k) { return map.has(k) ? map.get(k) : null; },
        setItem(k, v) { map.set(k, String(v)); },
        removeItem(k) { map.delete(k); }
    };
}

describe("Storage utility", () => {
    it("reads and writes JSON safely", () => {
        const mock = createMemoryStorage();
        const writeRes = storage.writeJSON("k", { hello: "world" }, mock);
        assert.equal(writeRes.ok, true);

        const readRes = storage.readJSON("k", null, mock);
        assert.equal(readRes.ok, true);
        assert.deepEqual(readRes.value, { hello: "world" });
    });

    it("handles corrupted JSON without throwing", () => {
        const mock = createMemoryStorage({ bad: "{not-valid-json" });
        const readRes = storage.readJSON("bad", ["fallback"], mock);
        assert.equal(readRes.ok, false);
        assert.deepEqual(readRes.value, ["fallback"]);
        assert.ok(readRes.error);
    });

    it("detects QuotaExceededError cleanly", () => {
        const fullStore = {
            setItem() {
                const err = new Error("quota");
                err.name = "QuotaExceededError";
                throw err;
            }
        };
        const res = storage.writeJSON("x", { big: true }, fullStore);
        assert.equal(res.ok, false);
        assert.equal(res.quotaExceeded, true);
        assert.match(res.error, /Storage is full/i);
    });

    it("escapes HTML special characters", () => {
        assert.equal(
            storage.escapeHTML(`<script>alert("x")</script>`),
            "&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;"
        );
    });
});

describe("Scrapbook Memories", () => {
    const sampleDataUrl = "data:image/jpeg;base64,abc123";

    it("validates image file types and sizes", () => {
        assert.equal(scrapbook.validateImageFile({ type: "image/jpeg", size: 1024 }).ok, true);
        assert.equal(scrapbook.validateImageFile({ type: "application/pdf", size: 1024 }).ok, false);
        assert.equal(scrapbook.validateImageFile({ type: "image/png", size: 0 }).ok, false);
        assert.equal(scrapbook.validateImageFile({ type: "image/png", size: scrapbook.MAX_IMAGE_BYTES + 1 }).ok, false);
    });

    it("creates, updates, and deletes memory records cleanly", () => {
        const created = scrapbook.createMemoryRecord({
            imageData: sampleDataUrl,
            caption: "Sunset walk",
            date: "2026-12-20"
        });
        assert.equal(created.ok, true);
        assert.equal(created.record.caption, "Sunset walk");
        assert.equal(created.record.favorite, false);

        const updated = scrapbook.updateMemoryRecord([created.record], created.record.id, {
            caption: "Golden hour by the lake",
            date: "2026-12-21"
        });
        assert.equal(updated.ok, true);
        assert.equal(updated.record.caption, "Golden hour by the lake");
        assert.equal(updated.record.date, "2026-12-21");

        const deleted = scrapbook.deleteMemoryRecord(updated.memories, created.record.id);
        assert.equal(deleted.ok, true);
        assert.equal(deleted.memories.length, 0);
    });

    it("rejects invalid memory image data and bad dates", () => {
        assert.equal(scrapbook.validateMemoryInput({ imageData: "javascript:alert(1)" }).ok, false);
        assert.equal(scrapbook.validateMemoryInput({ imageData: sampleDataUrl, date: "not-a-date" }).ok, false);
    });
});

describe("Mood Tracker", () => {
    it("validates mood selection and auto-timestamps entries", () => {
        assert.equal(moods.validateMoodInput({ mood: "unknown" }).ok, false);

        const fixedTime = new Date("2026-12-27T18:30:00Z");
        const created = moods.createMoodRecord({ mood: "calm", note: "Rainy tea evening" }, fixedTime);
        assert.equal(created.ok, true);
        assert.equal(created.record.mood, "calm");
        assert.equal(created.record.createdAt, fixedTime.toISOString());
        assert.ok(created.record.dateLabel);
        assert.ok(created.record.timeLabel);
    });

    it("updates, deletes, computes stats, and builds calendar cells", () => {
        const a = moods.createMoodRecord({ mood: "joyful", note: "Good news" }, new Date(2026, 11, 5, 9, 0)).record;
        const b = moods.createMoodRecord({ mood: "calm", note: "Morning walk" }, new Date(2026, 11, 5, 20, 0)).record;
        const c = moods.createMoodRecord({ mood: "joyful", note: "Dinner" }, new Date(2026, 11, 12, 19, 0)).record;

        const stats = moods.computeMoodStats([a, b, c]);
        assert.equal(stats[0].id, "joyful");
        assert.equal(stats[0].count, 2);
        assert.equal(stats[0].percent, 67);

        const cells = moods.buildCalendarMonth([a, b, c], 2026, 11);
        const day5 = cells.find((cell) => !cell.empty && cell.day === 5);
        assert.equal(day5.entries.length, 2);

        const edited = moods.updateMoodRecord([a, b], a.id, { mood: "grateful", note: "Updated" });
        assert.equal(edited.ok, true);
        assert.equal(edited.record.mood, "grateful");

        const deleted = moods.deleteMoodRecord(edited.entries, b.id);
        assert.equal(deleted.ok, true);
        assert.equal(deleted.entries.length, 1);
    });
});

describe("Diary Library and Search", () => {
    const samplePages = [
        {
            id: "e1",
            heading: "Morning Coffee",
            entry: "Quiet thoughts beside the window with warm coffee.",
            isoDate: "2026-12-01",
            tags: ["routine", "calm"],
            updatedAt: "2026-12-01T08:00:00Z"
        },
        {
            id: "e2",
            heading: "Autumn Train Ride",
            entry: "Golden leaves drifting past the glass.",
            isoDate: "2026-12-15",
            tags: ["travel"],
            updatedAt: "2026-12-15T16:00:00Z"
        },
        {
            id: "e3",
            heading: "Bookshelf Notes",
            entry: "Finished a classic novel about friendship and coffee.",
            isoDate: "2026-12-10",
            tags: ["reading", "calm"],
            updatedAt: "2026-12-10T21:00:00Z"
        }
    ];

    it("counts words and formats previews", () => {
        assert.equal(library.getWordCount("one two three"), 3);
        assert.equal(library.getWordCount("   "), 0);
        assert.match(library.getPreviewText("a".repeat(200), 50), /\.\.\.$/);
    });

    it("searches by title, content, and tags", () => {
        assert.equal(library.filterAndSortEntries(samplePages, { query: "train" }).length, 1);
        assert.equal(library.filterAndSortEntries(samplePages, { query: "coffee" }).length, 2);
        assert.equal(library.filterAndSortEntries(samplePages, { query: "reading" }).length, 1);
    });

    it("sorts and filters by date range and tag", () => {
        const newest = library.filterAndSortEntries(samplePages, { sortBy: "newest" });
        assert.deepEqual(newest.map((p) => p.id), ["e2", "e3", "e1"]);

        const oldest = library.filterAndSortEntries(samplePages, { sortBy: "oldest" });
        assert.deepEqual(oldest.map((p) => p.id), ["e1", "e3", "e2"]);

        const byTitle = library.filterAndSortEntries(samplePages, { sortBy: "title" });
        assert.deepEqual(byTitle.map((p) => p.id), ["e2", "e3", "e1"]);

        const ranged = library.filterAndSortEntries(samplePages, { dateFrom: "2026-12-05", dateTo: "2026-12-12" });
        assert.deepEqual(ranged.map((p) => p.id), ["e3"]);

        const tagged = library.filterAndSortEntries(samplePages, { selectedTag: "calm" });
        assert.equal(tagged.length, 2);
        assert.deepEqual(library.extractAllTags(samplePages), ["calm", "reading", "routine", "travel"]);
    });
});

describe("Letters to My Future Self", () => {
    it("requires future reveal dates when creating letters", () => {
        assert.equal(
            letters.validateLetterInput({ title: "Hi", body: "Text", revealDate: "2026-12-28" }, "2026-12-28").ok,
            false
        );
        assert.equal(
            letters.validateLetterInput({ title: "Hi", body: "Text", revealDate: "2026-12-29" }, "2026-12-28").ok,
            true
        );
    });

    it("strictly enforces locking in application logic before reveal date", () => {
        const created = letters.createLetterRecord(
            { title: "Next Year", body: "Secret hope for 2027", revealDate: "2027-01-05" },
            "2026-12-28"
        );
        assert.equal(created.ok, true);

        const sealedVm = letters.getLetterViewModel(created.record, "2026-12-28");
        assert.equal(sealedVm.locked, true);
        assert.equal(sealedVm.body, null);

        const blockedOpen = letters.openLetterRecord([created.record], created.record.id, "2026-12-28");
        assert.equal(blockedOpen.ok, false);
        assert.equal(blockedOpen.locked, true);
        assert.equal(blockedOpen.letter, null);

        // Refuse bypassing lock by editing body or setting past date
        const blockedBodyEdit = letters.updateLetterRecord(
            [created.record],
            created.record.id,
            { title: "Renamed", body: "Tampered" },
            "2026-12-28"
        );
        assert.equal(blockedBodyEdit.ok, false);
        assert.equal(blockedBodyEdit.locked, true);

        const blockedDateEdit = letters.updateLetterRecord(
            [created.record],
            created.record.id,
            { title: "Renamed", revealDate: "2026-12-27" },
            "2026-12-28"
        );
        assert.equal(blockedDateEdit.ok, false);
        assert.equal(blockedDateEdit.locked, true);

        // Allow safe rename + future reschedule
        const safeReschedule = letters.updateLetterRecord(
            [created.record],
            created.record.id,
            { title: "Still Sealed", revealDate: "2027-02-01" },
            "2026-12-28"
        );
        assert.equal(safeReschedule.ok, true);
        assert.equal(safeReschedule.record.body, null);
        assert.equal(safeReschedule.record.revealDate, "2027-02-01");

        // On reveal date, opening and editing body succeed
        const unlockedOpen = letters.openLetterRecord(safeReschedule.letters, created.record.id, "2027-02-01");
        assert.equal(unlockedOpen.ok, true);
        assert.equal(unlockedOpen.letter.body, "Secret hope for 2027");

        const revealedEdit = letters.updateLetterRecord(
            safeReschedule.letters,
            created.record.id,
            { title: "Opened Note", body: "Updated after reading" },
            "2027-02-01"
        );
        assert.equal(revealedEdit.ok, true);
        assert.equal(revealedEdit.record.body, "Updated after reading");
    });
});

describe("Ambient Music", () => {
    it("provides offline Web Audio tracks plus local music fallback entry", () => {
        assert.ok(ambient.DEFAULT_TRACKS.some((t) => t.type === "synth"));
        assert.ok(ambient.DEFAULT_TRACKS.some((t) => t.src === "assets/background-music.mp3"));
    });

    it("validates user-uploaded audio files", () => {
        assert.equal(ambient.validateAudioFile({ name: "rain.mp3", type: "audio/mpeg", size: 5000 }).ok, true);
        assert.equal(ambient.validateAudioFile({ name: "notes.txt", type: "text/plain", size: 120 }).ok, false);
        assert.equal(ambient.validateAudioFile({ name: "empty.mp3", type: "audio/mpeg", size: 0 }).ok, false);
    });
});

describe("Favorites and Bookmarks", () => {
    it("aggregates diary and scrapbook favorites and filters by type", () => {
        const diaryPages = [
            { id: "d1", heading: "Fav Entry", entry: "Lovely day", isoDate: "2026-12-20", favorite: true, tags: ["life"] },
            { id: "d2", heading: "Regular", entry: "Ordinary day", isoDate: "2026-12-21", favorite: false, tags: [] }
        ];
        const memories = [
            { id: "m1", caption: "Beach", date: "2026-12-22", imageData: "data:image/jpeg;base64,aaa", favorite: true },
            { id: "m2", caption: "Park", date: "2026-12-19", imageData: "data:image/jpeg;base64,bbb", favorite: false }
        ];

        const all = favorites.collectFavorites(diaryPages, memories);
        assert.equal(all.length, 2);
        assert.equal(all[0].type, "scrapbook");
        assert.equal(all[1].type, "diary");

        assert.equal(favorites.filterFavoritesByType(all, "all").length, 2);
        assert.equal(favorites.filterFavoritesByType(all, "diary").length, 1);
        assert.equal(favorites.filterFavoritesByType(all, "scrapbook").length, 1);
    });
});
