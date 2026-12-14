# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## [0.1.0] - 2026-12-15

### Added

- `detectAffiliateReferral` and `createDetector`: find affiliate click-ID parameters and affiliate, cashback and coupon referrer hosts on a navigation.
- `data/networks.json`: 16 entries covering 16 parameters and 22 hosts, with a validator and generated TypeScript module.
- `shouldStandDown` and `StandDownTracker` with a configurable window (default 24 hours) and pluggable storage.
- `StoreIndex`, `normalizeHost`, `registrableBrand`, `parseDomainList`, `hostMatches` for mapping page URLs to stores.
