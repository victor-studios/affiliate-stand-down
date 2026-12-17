# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.1.0] - 2026-12-18

### Added

- `detectAffiliateReferral` and `createDetector`: find affiliate click-ID parameters and affiliate, cashback and coupon referrer hosts on a navigation.
- `data/networks.json`: 16 entries covering 16 parameters and 22 hosts, with a validator and generated TypeScript module.
- `shouldStandDown` and `StandDownTracker` with a configurable window (default 24 hours) and pluggable storage.
- `StoreIndex`, `normalizeHost`, `registrableBrand`, `parseDomainList`, `hostMatches` for mapping page URLs to stores.

### Also in 0.1.0 (made before it was published)

#### Added

- Awin's short-link domain `tidd.ly` in `data/networks.json`.
- A `source` documentation link on 11 of the 16 network entries.
- `examples/chrome-storage-store.ts`: a tested `StandDownStore` for `chrome.storage.local` and `chrome.storage.session`. It is not part of the published package.

#### Fixed

- Leaving out the `generic` entry (`excludeNetworks: ["generic"]`, or `types` without `"generic"`) now also turns off the default `utm_medium` check, as the README describes. A pattern passed as `utmMediumPattern` is still used.
- `normalizeHost` no longer turns `www.com` into `com`.
- `parseDomainList` rejects IP addresses and names with a label that starts or ends with a hyphen.
- `StoreIndex`: a domain registered again under another store no longer leaves the first store behind in the regional-domain match.

#### Changed

- Minimum Node version is 20, the oldest version the tests run on.
