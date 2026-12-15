/**
 * Country-code and other multi-label suffixes, so "shop.co.uk" and "shop.de"
 * share the brand "shop". Single-label suffixes (.com, .ae, .de) use the label before them.
 * This is a short practical list, not the full Public Suffix List.
 */
const MULTI_SUFFIXES = new Set([
  "ac.uk",
  "co.uk",
  "gov.uk",
  "me.uk",
  "net.uk",
  "org.uk",
  "com.au",
  "net.au",
  "org.au",
  "edu.au",
  "co.nz",
  "net.nz",
  "org.nz",
  "co.jp",
  "ne.jp",
  "or.jp",
  "co.kr",
  "ne.kr",
  "or.kr",
  "co.in",
  "net.in",
  "org.in",
  "co.id",
  "co.il",
  "co.za",
  "co.th",
  "co.ke",
  "com.br",
  "com.mx",
  "com.ar",
  "com.tr",
  "com.sg",
  "com.hk",
  "com.tw",
  "com.my",
  "com.ph",
  "com.vn",
  "com.pk",
  "com.ng",
  "com.eg",
  "com.sa",
  "com.kw",
  "com.qa",
  "com.om",
  "com.bh",
  "com.lb",
  "com.cy",
  "com.co",
  "com.pe",
  "com.ec",
  "com.uy",
  "com.bd",
  "com.ua",
  "com.cn",
]);

/** The brand label of a host: "acme" for acme.ae, acme.com and www.acme.co.uk. */
export function registrableBrand(host: string): string | null {
  const labels = host.split(".").filter(Boolean);
  if (labels.length < 2) return null;
  const suffixLen = MULTI_SUFFIXES.has(labels.slice(-2).join(".")) ? 2 : 1;
  if (labels.length <= suffixLen) return null;
  return labels[labels.length - suffixLen - 1] ?? null;
}

/** Lowercased hostname without a leading "www.", or null if the input can't be parsed as a URL or host. */
export function normalizeHost(input: string): string | null {
  let host: string;
  try {
    host = new URL(input.includes("://") ? input : `https://${input}`).hostname;
  } catch {
    return null;
  }
  host = host.toLowerCase().replace(/\.$/, "");
  if (!host) return null;
  // Only strip "www." when a real domain is left, so "www.com" stays as it is.
  return host.startsWith("www.") && host.indexOf(".", 4) !== -1 ? host.slice(4) : host;
}

/** True when `host` is `domain` or a subdomain of it. Both must already be normalised. */
export function hostMatches(host: string, domain: string): boolean {
  return host === domain || host.endsWith(`.${domain}`);
}

/** Dot-separated labels of letters, digits and inner hyphens, at least two of them. */
const DOMAIN = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/;
const IPV4 = /^\d{1,3}(\.\d{1,3}){3}$/;

/**
 * Domains typed one per line or separated by commas/spaces; URLs are reduced to
 * their host. Returns unique hosts in order, and the entries that aren't valid domains.
 */
export function parseDomainList(input: string): { domains: string[]; invalid: string[] } {
  const domains: string[] = [];
  const invalid: string[] = [];
  for (const raw of input.split(/[\s,]+/).filter(Boolean)) {
    const host = normalizeHost(raw);
    if (host && DOMAIN.test(host) && !IPV4.test(host)) {
      if (!domains.includes(host)) domains.push(host);
    } else {
      invalid.push(raw);
    }
  }
  return { domains, invalid };
}
