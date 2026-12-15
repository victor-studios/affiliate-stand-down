import { normalizeHost, registrableBrand } from "./hosts.js";

/** A store and the domains it sells on. `key` is whatever id you use for the store. */
export interface StoreEntry {
  key: string;
  domains: string[];
}

/**
 * Index of store domains (e.g. "acme.com", "acme.co.uk") to store keys, used to
 * keep one stand-down record per store instead of per hostname.
 * Lookups match the domain itself and any subdomain of it, so
 * "checkout.acme.com" resolves to the store registered for "acme.com".
 */
export class StoreIndex {
  private readonly byDomain = new Map<string, string>();
  /** Brand → (registered domain → store key), so a domain that changes owner leaves no stale key behind. */
  private readonly byBrand = new Map<string, Map<string, string>>();

  constructor(entries: Iterable<StoreEntry> = []) {
    for (const { key, domains } of entries) {
      for (const domain of domains) this.add(domain, key);
    }
  }

  /** Register one domain for a store. Unparseable domains are ignored. */
  add(domain: string, key: string): void {
    const host = normalizeHost(domain);
    if (!host) return;
    this.byDomain.set(host, key);
    const brand = registrableBrand(host);
    if (!brand) return;
    const domains = this.byBrand.get(brand) ?? new Map<string, string>();
    domains.set(host, key);
    this.byBrand.set(brand, domains);
  }

  /**
   * Store key for a page URL. An exact domain wins. Otherwise a single store
   * that owns that brand in another region matches, so acme.com finds a store
   * registered as acme.ae. Returns null when nothing or more than one store matches.
   */
  match(url: string): string | null {
    const all = this.matchAll(url);
    return all.length === 1 ? (all[0] ?? null) : null;
  }

  /**
   * Every store for this page. One exact domain match, or every store that shares
   * the brand when the region itself is not registered (acme.com and acme.jp stay
   * separate on their own domains).
   */
  matchAll(url: string): string[] {
    const exact = this.exactMatch(url);
    if (exact) return [exact];
    const host = normalizeHost(url);
    if (!host) return [];
    const brand = registrableBrand(host);
    return brand ? [...new Set(this.byBrand.get(brand)?.values())] : [];
  }

  private exactMatch(url: string): string | null {
    const host = normalizeHost(url);
    if (!host) return null;
    const labels = host.split(".");
    // Stop before the bare TLD so "com" alone never matches.
    for (let i = 0; i < labels.length - 1; i++) {
      const key = this.byDomain.get(labels.slice(i).join("."));
      if (key) return key;
    }
    return null;
  }
}
