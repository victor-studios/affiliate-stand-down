// A StandDownStore backed by chrome.storage, so stand-down records survive a
// Manifest V3 service worker going to sleep.
//
// Copy this file into your extension and change the import below to
// "@victor-studios/affiliate-stand-down". It is not part of the published package.
import type { StandDownRecord, StandDownStore } from "../src/index.js";

/**
 * The part of `chrome.storage.local` / `chrome.storage.session` this store uses.
 * Typed structurally, so `@types/chrome` is not needed.
 */
export interface StorageAreaLike {
  get(key: string): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
  remove(key: string): Promise<void>;
}

function isRecord(value: unknown): value is StandDownRecord {
  if (typeof value !== "object" || value === null) return false;
  const { at, networks } = value as Partial<StandDownRecord>;
  return typeof at === "number" && Array.isArray(networks) && networks.every((n) => typeof n === "string");
}

/**
 * A {@link StandDownStore} that keeps each record under `prefix + key` in a
 * `chrome.storage` area. Anything stored under that name that is not a valid
 * record reads as missing.
 *
 * ```ts
 * const tracker = new StandDownTracker({ store: chromeStorageStore(chrome.storage.local) });
 * ```
 */
export function chromeStorageStore(area: StorageAreaLike, prefix = "sd:"): StandDownStore {
  return {
    async get(key) {
      const name = prefix + key;
      const value = (await area.get(name))[name];
      return isRecord(value) ? value : undefined;
    },
    set: (key, record) => area.set({ [prefix + key]: record }),
    delete: (key) => area.remove(prefix + key),
  };
}
