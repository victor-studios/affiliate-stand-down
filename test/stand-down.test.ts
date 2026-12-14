import { describe, expect, it } from "vitest";
import {
  DEFAULT_STAND_DOWN_MS,
  type StandDownRecord,
  StandDownTracker,
  StoreIndex,
  shouldStandDown,
} from "../src/index.js";

const HOUR = 3_600_000;

describe("shouldStandDown", () => {
  const now = 1_000_000_000_000;
  it("stands down inside the window", () => {
    expect(shouldStandDown(now - 60_000, now)).toBe(true);
  });
  it("releases after the window", () => {
    expect(shouldStandDown(now - 25 * HOUR, now)).toBe(false);
  });
  it("releases exactly at the window edge", () => {
    expect(shouldStandDown(now - DEFAULT_STAND_DOWN_MS, now)).toBe(false);
    expect(shouldStandDown(now - DEFAULT_STAND_DOWN_MS + 1, now)).toBe(true);
  });
  it("does nothing without a referral", () => {
    expect(shouldStandDown(null, now)).toBe(false);
    expect(shouldStandDown(undefined, now)).toBe(false);
    expect(shouldStandDown(Number.NaN, now)).toBe(false);
  });
  it("takes a custom window", () => {
    expect(shouldStandDown(now - 2 * HOUR, now, HOUR)).toBe(false);
    expect(shouldStandDown(now - 2 * HOUR, now, 3 * HOUR)).toBe(true);
    expect(shouldStandDown(now - 1, now, 0)).toBe(false);
  });
});

describe("StandDownTracker", () => {
  function setup(options: ConstructorParameters<typeof StandDownTracker>[0] = {}) {
    let now = 1_000_000_000_000;
    const tracker = new StandDownTracker({ now: () => now, ...options });
    return {
      tracker,
      advance: (ms: number) => {
        now += ms;
      },
    };
  }

  it("stands down for the default 24 hours after a foreign referral, then releases", async () => {
    const { tracker, advance } = setup();
    expect((await tracker.check("https://shop.example/cart")).standDown).toBe(false);

    const signals = await tracker.observe("https://www.shop.example/?awc=1_2_3", "https://www.awin1.com/x");
    expect(signals).toHaveLength(2);

    const first = await tracker.check("https://shop.example/cart");
    expect(first.standDown).toBe(true);
    expect(first.record?.networks).toEqual(["awin"]);
    expect(first.remainingMs).toBe(DEFAULT_STAND_DOWN_MS);

    advance(23 * HOUR);
    expect((await tracker.check("https://shop.example/cart")).remainingMs).toBe(HOUR);
    advance(HOUR);
    expect(await tracker.check("https://shop.example/cart")).toEqual({
      standDown: false,
      record: null,
      remainingMs: 0,
    });
  });

  it("does not record ordinary navigations", async () => {
    const { tracker } = setup();
    expect(
      await tracker.observe("https://shop.example/?utm_source=newsletter", "https://www.google.com/"),
    ).toEqual([]);
    expect((await tracker.check("https://shop.example/")).standDown).toBe(false);
  });

  it("keeps stores separate", async () => {
    const { tracker } = setup();
    await tracker.observe("https://shop.example/?cjevent=abc");
    expect((await tracker.check("https://other.example/")).standDown).toBe(false);
  });

  it("restarts the window on a newer referral", async () => {
    const { tracker, advance } = setup({ windowMs: 2 * HOUR });
    await tracker.observe("https://shop.example/?cjevent=abc");
    advance(HOUR);
    await tracker.observe("https://shop.example/?sscid=def");
    advance(1.5 * HOUR);
    const d = await tracker.check("https://shop.example/");
    expect(d.standDown).toBe(true);
    expect(d.record?.networks).toEqual(["shareasale"]);
  });

  it("clears a record on request", async () => {
    const { tracker } = setup();
    await tracker.observe("https://shop.example/?cjevent=abc");
    await tracker.clear("https://shop.example/anything");
    expect((await tracker.check("https://shop.example/")).standDown).toBe(false);
  });

  it("shares one record across a store's domains with keyFor", async () => {
    const stores = new StoreIndex([{ key: "acme", domains: ["acme.com", "acme.co.uk"] }]);
    const { tracker } = setup({ keyFor: (url) => stores.match(url) });
    await tracker.observe("https://www.acme.co.uk/?irclickid=zzz");
    expect((await tracker.check("https://checkout.acme.com/pay")).standDown).toBe(true);
    // unknown store: nothing stored, nothing to stand down for
    await tracker.observe("https://unknown.example/?irclickid=zzz");
    expect((await tracker.check("https://unknown.example/")).standDown).toBe(false);
  });

  it("works with an asynchronous store and removes expired records", async () => {
    const data = new Map<string, StandDownRecord>();
    const { tracker, advance } = setup({
      windowMs: HOUR,
      store: {
        get: async (k) => data.get(k),
        set: async (k, r) => void data.set(k, r),
        delete: async (k) => void data.delete(k),
      },
    });
    await tracker.observe("https://shop.example/?pjid=1");
    expect(data.get("shop.example")).toEqual({ at: 1_000_000_000_000, networks: ["pepperjam"] });
    advance(HOUR);
    expect((await tracker.check("https://shop.example/")).standDown).toBe(false);
    expect(data.size).toBe(0);
  });

  it("passes detector options through", async () => {
    const { tracker } = setup({ isOwnSignal: (s) => s.kind === "param" && s.value === "mine" });
    await tracker.observe("https://shop.example/?irclickid=mine");
    expect((await tracker.check("https://shop.example/")).standDown).toBe(false);
  });

  it("rejects a bad window", () => {
    expect(() => new StandDownTracker({ windowMs: -1 })).toThrow(RangeError);
    expect(() => new StandDownTracker({ windowMs: Number.NaN })).toThrow(RangeError);
  });

  it("handles unparseable URLs", async () => {
    const { tracker } = setup();
    expect(await tracker.observe("nope")).toEqual([]);
    expect((await tracker.check("http://")).standDown).toBe(false);
  });
});
