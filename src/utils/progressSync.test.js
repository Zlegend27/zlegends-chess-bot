import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/* Two devices and one database, all fake: `on(device, fn)` runs with that
   device's storage. The database hands back its fields in another order. */
const w = vi.hoisted(() => ({ rows: {}, clock: 0, settings: {}, user: "ann", error: null, reads: [], writes: [] }));
const shuffle = (v) => (Array.isArray(v) ? v.map(shuffle) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).reverse().map(([k, x]) => [k, shuffle(x)])) : v);
vi.mock("./supabase.js", () => ({
  getSupabase: async () => ({
    auth: { getSession: async () => ({ data: { session: w.user && { user: { id: w.user } } } }) },
    from: () => ({
      select: (columns) => ({ eq: (_, id) => ({ maybeSingle: async () => {
        if (w.error) return { data: null, error: w.error };
        w.reads.push(columns);
        return { data: w.rows[id] ? shuffle(structuredClone(w.rows[id])) : null, error: null };
      } }) }),
      upsert: (row) => ({ select: () => ({ single: async () => {
        if (w.writeError) return { data: null, error: w.writeError };
        const { user_id, ...parts } = JSON.parse(JSON.stringify(row));
        w.writes.push(Object.keys(parts));
        w.rows[user_id] = { ...w.rows[user_id], ...parts, updated_at: "t" + ++w.clock };
        return { data: { updated_at: w.rows[user_id].updated_at }, error: null };
      } }) }),
    }),
  }),
}));
vi.mock("./storage.js", () => ({
  loadSetting: (k, d) => (k in w.settings ? JSON.parse(w.settings[k]) : d),
  saveSetting: (k, v) => { w.settings[k] = JSON.stringify(v); },
}));
let sync, misses, reports, training, note;
const settle = async () => { await sync.syncProgress(); };
const on = async (device, fn) => { w.settings = device; sync.followAccount(w.user); await settle(); await fn?.(); await settle(); sync.followAccount(null); };

const puzzle = (id) => ({ id, rating: 800, fen: "f", moves: ["e4"], themes: "f" });
const report = (key, at) => ({ v: 1, key, site: "lichess", name: key, at, games: [], report: { games: 0, findings: [] } });
const five = (over = {}) => ({ key: "a", day: 10, level: 900, queue: ["1", "2", "3"].map(puzzle), done: [], solved: [], seen: [], at: 1, ...over });

beforeEach(async () => {
  vi.resetModules();
  Object.assign(w, { rows: {}, clock: 0, settings: {}, user: "ann", error: null, writeError: null, reads: [], writes: [] });
  vi.stubGlobal("window", new EventTarget());
  vi.stubGlobal("document", Object.assign(new EventTarget(), { visibilityState: "visible" }));
  [sync, misses, reports, training, note] = await Promise.all([import("./progressSync.js"), import("./missedPuzzles.js"), import("./reportGames.js"), import("./training.js"), import("./progressNote.js")]);
});
afterEach(() => { sync.followAccount(null); vi.unstubAllGlobals(); });

describe("two devices", () => {
  it("brings everything to a new device", async () => {
    const phone = {}, laptop = {};
    await on(phone, () => { reports.keepReport(report("a", 5), true); training.saveTraining(five()); misses.addMiss(puzzle("x")); });
    let told = 0;
    window.addEventListener(sync.SYNCED, () => { told++; });
    await on(laptop, () => {
      expect(reports.ownReport().key).toBe("a");
      expect(training.loadTraining().queue).toHaveLength(3);
      expect(misses.loadMisses().map((p) => p.id)).toEqual(["x"]);
    });
    expect(told).toBe(1);
  });

  it("takes a puzzle solved on one off the other, and keeps both's new misses", async () => {
    const phone = {}, laptop = {};
    await on(phone, () => { misses.addMiss(puzzle("x")); misses.addMiss(puzzle("y")); });
    await on(laptop);
    /* Both offline. */
    w.settings = phone; misses.clearMiss("x"); misses.addMiss(puzzle("p"));
    w.settings = laptop; misses.addMiss(puzzle("l"));
    await on(phone); await on(laptop); await on(phone);
    for (const d of [phone, laptop]) { w.settings = d; expect(misses.loadMisses().map((p) => p.id).sort()).toEqual(["l", "p", "y"]); }
  });

  it("settles: with nothing new it only looks, and a change sends only its part", async () => {
    const phone = {}, laptop = {};
    await on(phone, () => { reports.keepReport(report("a", 5), true); misses.addMiss(puzzle("x")); });
    await on(laptop); await on(phone);
    w.reads = []; w.writes = [];
    await on(phone); await on(laptop);
    expect(w.reads.every((c) => c === "updated_at")).toBe(true);
    expect(w.writes).toEqual([]);
    await on(laptop, () => misses.addMiss(puzzle("z")));
    expect(w.writes).toEqual([["misses"]]);
  });

  it("never sends the report of someone just looked up", async () => {
    await on({}, () => reports.keepReport(report("them", 5), false));
    expect(JSON.stringify(w.rows)).not.toContain("them");
  });
});

describe("accounts", () => {
  it("adds what was done signed out, but not another account's", async () => {
    const shared = {};
    w.settings = shared; misses.addMiss(puzzle("before"));
    await on(shared);
    expect(w.rows.ann.misses.list).toHaveLength(1);
    w.user = "ben";
    await on(shared, () => expect(misses.loadMisses()).toEqual([]));
    expect(w.rows.ben?.misses?.list ?? []).toEqual([]);
    w.user = "ann";
    await on(shared, () => expect(misses.loadMisses().map((p) => p.id)).toEqual(["before"]));
  });

  it("leaves the device alone without the table, even for another account", async () => {
    const d = {};
    await on(d, () => misses.addMiss(puzzle("x")));
    w.user = "ben"; w.error = { code: "PGRST205" };
    await on(d, () => misses.addMiss(puzzle("y")));
    expect(misses.loadMisses().map((p) => p.id)).toEqual(["x", "y"]);
  });

  it("sends a change later if saving failed", async () => {
    const d = {};
    await on(d, () => misses.addMiss(puzzle("x")));
    w.writeError = { code: "500" };
    await on(d, () => misses.addMiss(puzzle("y")));
    expect(note.syncState().dirty).toEqual(["misses"]);
    w.writeError = null;
    await on(d);
    expect(w.rows.ann.misses.list).toHaveLength(2);
  });
});

describe("merging", () => {
  it("counts training solved on either device, and keeps the level of the latest", () => {
    const a = five({ queue: [puzzle("2"), puzzle("3")], done: ["1"], at: 5 }), b = five({ queue: [puzzle("1"), puzzle("3")], done: ["2"], at: 9, level: 950 });
    const m = sync.mergeTraining(a, b, "a");
    expect(m.queue.map((p) => p.id)).toEqual(["3"]);
    expect(m.done.sort()).toEqual(["1", "2"]);
    expect(m.level).toBe(950);
  });
  it("takes the further along of two different sets, and a new day over an old one", () => {
    const other = five({ queue: [puzzle("8")], done: ["7"], at: 1 });
    expect(sync.mergeTraining(five({ at: 9 }), other, "a").done).toEqual(["7"]);
    expect(sync.mergeTraining(other, five({ day: 11 }), "a").day).toBe(11);
    expect(sync.mergeTraining(five({ day: 11 }), five({ key: "b" }), "b").key).toBe("b");
  });
  it("joins streaks that touch", () => {
    const s = sync.mergeStreak;
    expect(s({ day: 5, count: 5 }, { day: 6, count: 1 })).toEqual({ day: 6, count: 6 });
    expect(s({ day: 5, count: 5 }, { day: 7, count: 1 })).toEqual({ day: 7, count: 1 });
    expect(s({ day: 6, count: 2 }, { day: 6, count: 4 })).toEqual({ day: 6, count: 4 });
    expect(s(null, { day: 6, count: 4 })).toEqual({ day: 6, count: 4 });
  });
  it("keeps the newer report, and the player chosen last", () => {
    expect(sync.mergeReport(report("a", 5), report("a", 9)).at).toBe(9);
    expect(sync.mergeReport({ ...report("a", 5), chosen: 20 }, report("b", 9)).key).toBe("a");
  });
});
