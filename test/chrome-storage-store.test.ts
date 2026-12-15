import { describe, expect, it } from "vitest";
import { chromeStorageStore, type StorageAreaLike } from "../examples/chrome-storage-store.js";
import { DEFAULT_STAND_DOWN_MS, StandDownTracker } from "../src/index.js";

const HOUR = 3_600_000;

/** A tiny in-memory stand-in for chrome.storage.local / chrome.storage.session. */
function fakeStorageArea(initial: Record<string, unknown> = {}) {
  const items = new Map<string, unknown>(Object.entries(initial));
  const calls: string[] = [];
  const area: StorageAreaLike = {
    async get(key) {
      calls.push(`get ${key}`);
      // chrome.storage returns only the keys that exist, as copies.
      return items.has(key) ? { [key]: structuredClone(items.get(key)) } : {};
    },
    async set(values) {
      calls.push(`set ${Object.keys(values).join(",")}`);
      for (const [key, value] of Object.entries(values)) items.set(key, structuredClone(value));
    },
    async remove(key) {
      calls.push(`remove ${key}`);
      items.delete(key);
    },
  };
  return { area, items, calls };
}

function setup(area: StorageAreaLike, prefix?: string) {
  let now = 1_000_000_000_000;
  const tracker = new StandDownTracker({
    store: prefix === undefined ? chromeStorageStore(area) : chromeStorageStore(area, prefix),
    now: () => now,
  });
  return {
    tracker,
    advance: (ms: number) => {
      now += ms;
    },
  };
}

describe("chromeStorageStore example", () => {
  it("runs observe, check and expiry through a StandDownTracker", async () => {
    const { area, items, calls } = fakeStorageArea();
    const { tracker, advance } = setup(area);

    await tracker.observe("https://www.shop.example/?awc=1_2_3", "https://www.awin1.com/x");
    expect(items.get("sd:shop.example")).toEqual({ at: 1_000_000_000_000, networks: ["awin"] });

    const first = await tracker.check("https://shop.example/cart");
    expect(first).toEqual({
      standDown: true,
      record: { at: 1_000_000_000_000, networks: ["awin"] },
      remainingMs: DEFAULT_STAND_DOWN_MS,
    });

    advance(23 * HOUR);
    expect((await tracker.check("https://shop.example/cart")).remainingMs).toBe(HOUR);

    advance(HOUR);
    expect(await tracker.check("https://shop.example/cart")).toEqual({
      standDown: false,
      record: null,
      remainingMs: 0,
    });
    expect(items.has("sd:shop.example")).toBe(false);
    expect(calls).toContain("remove sd:shop.example");
  });

  it("reports no record for a store it has never seen", async () => {
    const { area } = fakeStorageArea();
    const { tracker } = setup(area);
    expect((await tracker.check("https://other.example/")).standDown).toBe(false);
  });

  it("uses a custom prefix and leaves other keys alone", async () => {
    const { area, items } = fakeStorageArea({ settings: { theme: "dark" } });
    const { tracker } = setup(area, "standdown/");
    await tracker.observe("https://shop.example/?cjevent=abc");
    expect([...items.keys()].sort()).toEqual(["settings", "standdown/shop.example"]);
    await tracker.clear("https://shop.example/");
    expect([...items.keys()]).toEqual(["settings"]);
  });

  it("reads a malformed value as no record", async () => {
    const { area } = fakeStorageArea({
      "sd:a.example": "not a record",
      "sd:b.example": { at: "yesterday", networks: [] },
      "sd:c.example": { at: 1, networks: [42] },
    });
    const store = chromeStorageStore(area);
    expect(await store.get("a.example")).toBeUndefined();
    expect(await store.get("b.example")).toBeUndefined();
    expect(await store.get("c.example")).toBeUndefined();
  });
});
