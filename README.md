# affiliate-stand-down

[![CI](https://github.com/victor-studios/affiliate-stand-down/actions/workflows/ci.yml/badge.svg)](https://github.com/victor-studios/affiliate-stand-down/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/@victor-studios/affiliate-stand-down)](https://www.npmjs.com/package/@victor-studios/affiliate-stand-down)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/victor-studios/affiliate-stand-down/badge)](https://scorecard.dev/viewer/?uri=github.com/victor-studios/affiliate-stand-down)

Detect whether a shopper already arrived through another affiliate, cashback or coupon site, so your browser extension **stands down** instead of overwriting their click.

- Recognises 16 click-ID parameters and 23 redirect/site domains from the large affiliate networks (Impact, CJ, Rakuten, Awin, ShareASale, Partnerize and more) and from well-known cashback and coupon services.
- The data lives in one JSON file, [`data/networks.json`](data/networks.json), that anyone can extend with a pull request.
- A configurable stand-down window (24 hours by default) with a small tracker you can back with `chrome.storage`.
- TypeScript, ESM, zero runtime dependencies. Works in service workers, content scripts and Node 20+.

## Why

Affiliate networks pay the *last* click. If a shopper follows a creator's link to a store and your extension then fires its own affiliate link at checkout, your extension takes the commission the creator earned. Most network agreements require extensions to "stand down" in that case, but every extension has had to write that logic privately. This package is that logic, with the network data in the open.

## Install

```sh
npm install @victor-studios/affiliate-stand-down
```

## Quick start

```ts
import { detectAffiliateReferral, shouldStandDown } from "@victor-studios/affiliate-stand-down";

const signals = detectAffiliateReferral(
  "https://shop.example/product?irclickid=abc123",
  "https://click.linksynergy.com/deeplink?id=1",
);
// [
//   { kind: "param", network: "impact", name: "irclickid", value: "abc123" },
//   { kind: "referrer", network: "rakuten", host: "click.linksynergy.com" }
// ]

// Later, before you would activate your own link:
shouldStandDown(lastForeignReferralAt, Date.now()); // true for 24 hours after the referral
```

## A real example: a Manifest V3 background worker

```ts
import { StandDownTracker, StoreIndex } from "@victor-studios/affiliate-stand-down";
// Copied from examples/chrome-storage-store.ts in this repository.
import { chromeStorageStore } from "./chrome-storage-store";

// One record per store, shared across its regional domains.
const stores = new StoreIndex([
  { key: "acme", domains: ["acme.com", "acme.co.uk"] },
  { key: "globex", domains: ["globex.com"] },
]);

const tracker = new StandDownTracker({
  windowMs: 24 * 60 * 60 * 1000,
  keyFor: (url) => stores.match(url),
  // Records survive the service worker going to sleep.
  store: chromeStorageStore(chrome.storage.local),
  // Don't stand down for the click your own extension just made.
  isOwnSignal: (signal) => signal.kind === "param" && myRecentClickIds.has(signal.value),
});

// 1. Watch every top-level navigation.
//    webNavigation does not expose the referrer; a content script can send `document.referrer`.
chrome.webNavigation.onCommitted.addListener(async ({ frameId, url }) => {
  if (frameId === 0) await tracker.observe(url);
});
chrome.runtime.onMessage.addListener((msg, sender) => {
  if (msg.type === "page-referrer" && sender.url) void tracker.observe(sender.url, msg.referrer);
});

// 2. Ask before you activate your own affiliate link.
async function maybeActivate(pageUrl: string) {
  const { standDown, record, remainingMs } = await tracker.check(pageUrl);
  if (standDown) {
    console.debug(`standing down: ${record?.networks.join(", ")} for another ${Math.round(remainingMs / 60000)} min`);
    return; // still show codes if you like; just don't set your click
  }
  // ...activate your link
}
```

The store comes from [`examples/chrome-storage-store.ts`](examples/chrome-storage-store.ts): `chromeStorageStore(area, prefix = "sd:")` returns a `StandDownStore` for `chrome.storage.local` or `chrome.storage.session`, keeping each record under `sd:<key>`. It is typed structurally, so it needs no `@types/chrome`, and [`test/chrome-storage-store.test.ts`](test/chrome-storage-store.test.ts) runs it through `StandDownTracker` with an in-memory fake. It is an example to copy, not part of the published package.

## API

### Detection

| Export | What it does |
| --- | --- |
| `detectAffiliateReferral(landingUrl, referrer?, options?)` | Returns the `ReferralSignal[]` found. Empty array means no other affiliate was seen. |
| `createDetector(options?)` | Builds a reusable detector: `{ detect(landingUrl, referrer?), params, hosts }`. |
| `DEFAULT_NETWORKS` | The bundled entries from `data/networks.json`. |
| `DEFAULT_UTM_MEDIUM_PATTERN` | `/affiliate\|partner/i`, tested against `utm_medium`. |

`DetectorOptions`:

| Option | Default | Meaning |
| --- | --- | --- |
| `networks` | bundled data | Replace the data entirely. |
| `extraNetworks` | `[]` | Add entries (or add params/hosts to an existing id). |
| `types` | all | Keep only `"network"`, `"cashback"`, `"coupon"` and/or `"generic"` entries. Without `"generic"`, the default `utm_medium` check is off too. |
| `excludeNetworks` | `[]` | Network ids to leave out, e.g. `["generic"]`. Leaving out `generic` also turns off the default `utm_medium` check. |
| `excludeParams` | `[]` | Parameter names to ignore. |
| `excludeHosts` | `[]` | Referrer hosts to ignore (subdomains too), e.g. your own redirect domain. |
| `utmMediumPattern` | `/affiliate\|partner/i` | Pattern for `utm_medium`, or `false` to turn the check off. |
| `isOwnSignal` | none | Return `true` to drop a signal that came from your own click. |

Matching rules: parameter names are case-insensitive, empty values are ignored, the URL fragment is not read, and a host entry matches the domain itself and any subdomain (`awin1.com` matches `www.awin1.com`, never `notawin1.com`).

### Stand-down window

| Export | What it does |
| --- | --- |
| `shouldStandDown(lastForeignReferralAt, now, windowMs?)` | Pure check. `true` while `now - lastForeignReferralAt < windowMs`. |
| `DEFAULT_STAND_DOWN_MS` | `86_400_000` (24 hours). |
| `StandDownTracker` | `observe(url, referrer?)`, `check(url)`, `clear(url)`. Options: everything in `DetectorOptions` plus `windowMs`, `store`, `keyFor`, `detector`, `now`. |
| `memoryStore()` | The default in-memory `StandDownStore`. |

The 24-hour default is a starting point, not legal advice. Networks and individual advertisers set their own rules; some require standing down for the rest of the browser session, some for longer. Read the agreements you have signed and set `windowMs` to match.

### Store-domain helpers

| Export | What it does |
| --- | --- |
| `StoreIndex` | Maps page URLs to your store keys. Subdomains match; a brand registered on one regional domain also matches its other regions when that is unambiguous. |
| `normalizeHost(input)` | Lowercased hostname without `www.`, or `null`. |
| `registrableBrand(host)` | `"acme"` for `acme.com`, `www.acme.co.uk`, `acme.com.au`. Uses a short built-in suffix list, not the full Public Suffix List. |
| `parseDomainList(text)` | Splits user-typed domains/URLs into `{ domains, invalid }`. |
| `hostMatches(host, domain)` | `true` for the domain or a subdomain of it. |

### The data file

```ts
import data from "@victor-studios/affiliate-stand-down/networks.json" with { type: "json" };
```

Each entry looks like this:

```json
{
  "id": "awin",
  "name": "Awin",
  "type": "network",
  "params": ["awc"],
  "hosts": ["awin1.com"]
}
```

Missing a network, parameter or redirect domain? See [CONTRIBUTING.md](CONTRIBUTING.md) — adding one is a small JSON edit.

## What this does not do

- It does not read cookies. Networks that track only with a cookie on their own domain, and server-to-server tracking, leave nothing on the landing URL to detect.
- It cannot see a referrer the browser did not send (`Referrer-Policy: no-referrer`, or app-to-browser hand-offs). Click-ID parameters usually still arrive.
- `utm_medium=partner` and the generic `clickid`/`affid` parameters can produce false positives. A false positive means you stand down when you did not need to, which is the safe direction. Use `excludeNetworks: ["generic"]` (which also turns off the `utm_medium` check) or `utmMediumPattern` if that costs you too much.
- It is not a compliance certificate. It is the detection half; your extension still has to act on the answer.

## How it compares

We could not find another open-source library for this. The shopping extensions that implement stand-down (for example Honey, Capital One Shopping, Karma and Rakuten) keep their code and network lists private, so their behaviour can only be observed from outside. Their lists are very likely larger than ours and are maintained by dedicated compliance teams with direct network relationships; ours is small, public and open to correction.

If you only need the brand/domain matching, the [Public Suffix List](https://publicsuffix.org/) based parsers (`tldts`, `psl`) are more complete than the short suffix list built in here.

## Related

[coupon-field-finder](https://github.com/victor-studios/coupon-field-finder) (find the coupon box and order total on a checkout page); [safe-redirect-check](https://github.com/victor-studios/safe-redirect-check) (audit redirect chains and label affiliate hops); [parse-price](https://github.com/victor-studios/parse-price) (parse prices in any locale).

## Contributing

Bug reports, new networks and corrections are welcome. Start with [CONTRIBUTING.md](CONTRIBUTING.md). Please report security problems privately as described in [SECURITY.md](SECURITY.md).

## Licence

[MIT](LICENSE) © Victor Studios

Built by [Victor Studios](https://github.com/victor-studios). Documentation: [victor-studios.github.io/open-source](https://victor-studios.github.io/open-source/packages/affiliate-stand-down).
