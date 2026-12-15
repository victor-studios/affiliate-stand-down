import { hostMatches, normalizeHost } from "./hosts.js";
import { NETWORK_DATA } from "./networks.generated.js";
import type { NetworkEntry, NetworkType, ReferralSignal } from "./types.js";

/** The bundled entries from `data/networks.json`. Treat as read-only. */
export const DEFAULT_NETWORKS: readonly NetworkEntry[] = NETWORK_DATA.networks;

/** `utm_medium` values that count as an affiliate referral by default. */
export const DEFAULT_UTM_MEDIUM_PATTERN: RegExp = /affiliate|partner/i;

export interface DetectorOptions {
  /** Replace the bundled data entirely. Defaults to {@link DEFAULT_NETWORKS}. */
  networks?: readonly NetworkEntry[];
  /** Extra entries merged over the base list. An entry with an existing id adds to that network. */
  extraNetworks?: readonly NetworkEntry[];
  /**
   * Only use entries of these types, e.g. `["network"]` to ignore cashback and coupon sites.
   * Leaving out `"generic"` also turns off the default `utm_medium` check.
   */
  types?: readonly NetworkType[];
  /** Network ids to leave out, e.g. `["generic"]`, which also turns off the default `utm_medium` check. */
  excludeNetworks?: readonly string[];
  /** Click-ID parameter names to ignore (case-insensitive), e.g. a name your own store uses for something else. */
  excludeParams?: readonly string[];
  /** Hosts to ignore as referrers, e.g. your own redirect domain. Subdomains are ignored too. */
  excludeHosts?: readonly string[];
  /**
   * Pattern tested against `utm_medium`. A match yields a "generic" param signal.
   * Pass `false` to turn the check off. Defaults to {@link DEFAULT_UTM_MEDIUM_PATTERN}.
   */
  utmMediumPattern?: RegExp | false;
  /**
   * Called for every signal before it is returned. Return true to drop it,
   * for example when the click ID is one your own extension just issued.
   */
  isOwnSignal?: (signal: ReferralSignal) => boolean;
}

export interface Detector {
  /** Affiliate signals found on a landing URL and its referrer. Empty means no other affiliate was seen. */
  detect(landingUrl: string, referrer?: string | null): ReferralSignal[];
  /** Parameter name (lowercase) → network id, after options are applied. */
  readonly params: ReadonlyMap<string, string>;
  /** Host → network id, after options are applied. */
  readonly hosts: ReadonlyMap<string, string>;
}

/** Build a detector with your own configuration. Reuse it; building does the map setup once. */
export function createDetector(options: DetectorOptions = {}): Detector {
  const excludedNetworks = new Set(options.excludeNetworks ?? []);
  const excludedParams = new Set((options.excludeParams ?? []).map((p) => p.toLowerCase()));
  const excludedHosts = (options.excludeHosts ?? [])
    .map((h) => normalizeHost(h))
    .filter((h): h is string => h !== null);
  const types = options.types ? new Set(options.types) : null;

  const params = new Map<string, string>();
  const hosts = new Map<string, string>();
  for (const entry of [...(options.networks ?? DEFAULT_NETWORKS), ...(options.extraNetworks ?? [])]) {
    if (excludedNetworks.has(entry.id)) continue;
    if (types && !types.has(entry.type)) continue;
    for (const raw of entry.params) {
      const name = raw.toLowerCase();
      if (!excludedParams.has(name)) params.set(name, entry.id);
    }
    for (const raw of entry.hosts) {
      const host = normalizeHost(raw);
      if (host && !excludedHosts.some((x) => hostMatches(host, x))) hosts.set(host, entry.id);
    }
  }

  // The built-in utm_medium check belongs to the "generic" group, so it goes when that group is left out.
  // A pattern passed in `utmMediumPattern` is always used.
  const genericOn = !excludedNetworks.has("generic") && (!types || types.has("generic"));
  const utm =
    options.utmMediumPattern === undefined
      ? genericOn
        ? DEFAULT_UTM_MEDIUM_PATTERN
        : false
      : options.utmMediumPattern;
  const isOwn = options.isOwnSignal;

  function detect(landingUrl: string, referrer?: string | null): ReferralSignal[] {
    const signals: ReferralSignal[] = [];

    let query: URLSearchParams | null = null;
    try {
      query = new URL(landingUrl).searchParams;
    } catch {
      // Unparseable URL: no param signals.
    }
    if (query) {
      for (const [rawName, value] of query) {
        if (!value) continue;
        const name = rawName.toLowerCase();
        const network = params.get(name);
        if (network) {
          signals.push({ kind: "param", network, name, value });
        } else if (utm && name === "utm_medium" && !excludedParams.has(name) && testPattern(utm, value)) {
          signals.push({ kind: "param", network: "generic", name, value });
        }
      }
    }

    const refHost = referrer ? normalizeHost(referrer) : null;
    if (refHost && !excludedHosts.some((x) => hostMatches(refHost, x))) {
      const network = lookupHost(hosts, refHost);
      if (network) signals.push({ kind: "referrer", network, host: refHost });
    }

    return isOwn ? signals.filter((s) => !isOwn(s)) : signals;
  }

  return { detect, params, hosts };
}

/** Walks "a.b.example.com" → "b.example.com" → "example.com" so the most specific listed domain wins. */
function lookupHost(hosts: ReadonlyMap<string, string>, host: string): string | null {
  const labels = host.split(".");
  for (let i = 0; i < labels.length - 1; i++) {
    const network = hosts.get(labels.slice(i).join("."));
    if (network) return network;
  }
  return null;
}

function testPattern(pattern: RegExp, value: string): boolean {
  // A global or sticky regex keeps state between calls; reset it so results don't alternate.
  pattern.lastIndex = 0;
  return pattern.test(value);
}

let defaultDetector: Detector | undefined;

/**
 * Affiliate signals found on a landing URL and its referrer, using the bundled data.
 * Empty means no other affiliate was seen. Pass options to customise, or use
 * {@link createDetector} when you call this often with the same options.
 */
export function detectAffiliateReferral(
  landingUrl: string,
  referrer?: string | null,
  options?: DetectorOptions,
): ReferralSignal[] {
  if (options) return createDetector(options).detect(landingUrl, referrer);
  defaultDetector ??= createDetector();
  return defaultDetector.detect(landingUrl, referrer);
}
