export type { Detector, DetectorOptions } from "./detect.js";
export {
  createDetector,
  DEFAULT_NETWORKS,
  DEFAULT_UTM_MEDIUM_PATTERN,
  detectAffiliateReferral,
} from "./detect.js";
export { hostMatches, normalizeHost, parseDomainList, registrableBrand } from "./hosts.js";
export type {
  StandDownDecision,
  StandDownRecord,
  StandDownStore,
  StandDownTrackerOptions,
} from "./stand-down.js";
export { DEFAULT_STAND_DOWN_MS, memoryStore, StandDownTracker, shouldStandDown } from "./stand-down.js";
export type { StoreEntry } from "./store-index.js";
export { StoreIndex } from "./store-index.js";
export type { NetworkData, NetworkEntry, NetworkType, ReferralSignal } from "./types.js";
