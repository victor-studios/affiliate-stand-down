import type { Detector } from "./detect.js";
import { createDetector, type DetectorOptions } from "./detect.js";
import { normalizeHost } from "./hosts.js";
import type { ReferralSignal } from "./types.js";

/** Default time to stay hands-off after another affiliate referral on the same store: 24 hours. */
export const DEFAULT_STAND_DOWN_MS: number = 24 * 60 * 60 * 1000;

/**
 * Whether you must not activate your own affiliate link on a store.
 * `lastForeignReferralAt` is when another affiliate referral was last seen on this store (epoch ms).
 */
export function shouldStandDown(
  lastForeignReferralAt: number | null | undefined,
  now: number,
  windowMs: number = DEFAULT_STAND_DOWN_MS,
): boolean {
  if (lastForeignReferralAt == null || !Number.isFinite(lastForeignReferralAt)) return false;
  return now - lastForeignReferralAt < windowMs;
}

/** What is stored per store. Plain JSON, so it fits `chrome.storage`, `localStorage` or a database row. */
export interface StandDownRecord {
  /** Epoch ms of the last foreign referral. */
  at: number;
  /** Network ids seen on that visit. */
  networks: string[];
}

/** Minimal storage the tracker needs. May be synchronous or asynchronous. */
export interface StandDownStore {
  get(key: string): StandDownRecord | null | undefined | Promise<StandDownRecord | null | undefined>;
  set(key: string, record: StandDownRecord): void | Promise<void>;
  delete(key: string): void | Promise<void>;
}

export interface StandDownTrackerOptions extends DetectorOptions {
  /** Stand-down window in milliseconds. Defaults to {@link DEFAULT_STAND_DOWN_MS}. */
  windowMs?: number;
  /** Where records are kept. Defaults to an in-memory map, which is lost when a service worker sleeps. */
  store?: StandDownStore;
  /** A prebuilt detector. When given, the detector options on this object are ignored. */
  detector?: Detector;
  /**
   * Maps a page URL to the key a record is stored under. Defaults to the
   * normalised hostname. Pass `(url) => storeIndex.match(url)` to share one
   * record across a store's regional domains.
   */
  keyFor?: (url: string) => string | null;
  /** Clock, for tests. Defaults to `Date.now`. */
  now?: () => number;
}

export interface StandDownDecision {
  /** True when you must not activate your own affiliate link. */
  standDown: boolean;
  /** The record behind the decision, if any. */
  record: StandDownRecord | null;
  /** Milliseconds until the window ends. 0 when not standing down. */
  remainingMs: number;
}

/**
 * Remembers foreign affiliate referrals per store and answers "may I activate my link here?".
 * Call {@link StandDownTracker.observe} on every top-level navigation, and
 * {@link StandDownTracker.check} right before you would set your own affiliate click.
 */
export class StandDownTracker {
  readonly windowMs: number;
  private readonly store: StandDownStore;
  private readonly detector: Detector;
  private readonly keyFor: (url: string) => string | null;
  private readonly now: () => number;

  constructor(options: StandDownTrackerOptions = {}) {
    const windowMs = options.windowMs ?? DEFAULT_STAND_DOWN_MS;
    if (!Number.isFinite(windowMs) || windowMs < 0) {
      throw new RangeError("windowMs must be a non-negative finite number");
    }
    this.windowMs = windowMs;
    this.store = options.store ?? memoryStore();
    this.detector = options.detector ?? createDetector(options);
    this.keyFor = options.keyFor ?? normalizeHost;
    this.now = options.now ?? Date.now;
  }

  /**
   * Inspect a navigation. If it carries another affiliate's signals, the visit is
   * recorded and the window (re)starts. Returns the signals found.
   */
  async observe(landingUrl: string, referrer?: string | null): Promise<ReferralSignal[]> {
    const signals = this.detector.detect(landingUrl, referrer);
    if (signals.length === 0) return signals;
    const key = this.keyFor(landingUrl);
    if (key === null) return signals;
    const networks = [...new Set(signals.map((s) => s.network))];
    await this.store.set(key, { at: this.now(), networks });
    return signals;
  }

  /** Whether to stand down on this page right now. Expired records are removed. */
  async check(pageUrl: string): Promise<StandDownDecision> {
    const key = this.keyFor(pageUrl);
    const record = key === null ? null : ((await this.store.get(key)) ?? null);
    if (key === null || !record) return { standDown: false, record: null, remainingMs: 0 };
    const now = this.now();
    if (!shouldStandDown(record.at, now, this.windowMs)) {
      await this.store.delete(key);
      return { standDown: false, record: null, remainingMs: 0 };
    }
    return { standDown: true, record, remainingMs: Math.max(0, record.at + this.windowMs - now) };
  }

  /** Forget the record for this page's store, e.g. after the shopper explicitly clicks your own offer. */
  async clear(pageUrl: string): Promise<void> {
    const key = this.keyFor(pageUrl);
    if (key !== null) await this.store.delete(key);
  }
}

/** A {@link StandDownStore} backed by a Map. */
export function memoryStore(): StandDownStore {
  const map = new Map<string, StandDownRecord>();
  return {
    get: (key) => map.get(key),
    set: (key, record) => {
      map.set(key, record);
    },
    delete: (key) => {
      map.delete(key);
    },
  };
}
