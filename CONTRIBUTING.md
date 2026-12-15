# Contributing

Thanks for helping. The most useful contributions are **new or corrected network data**, bug reports with a reproducing URL, and tests.

## Setup

```sh
git clone https://github.com/victor-studios/affiliate-stand-down.git
cd affiliate-stand-down
npm install
npm test
```

Before you open a pull request, run all four checks. CI runs the same ones.

```sh
npm run lint        # Biome, plus a check that the generated data file is current
npm run typecheck
npm test
npm run build
```

`npm run format` fixes formatting for you.

## Adding or changing a network

All network data is in [`data/networks.json`](data/networks.json). You do not need to touch TypeScript.

1. Add or edit an entry:

   ```json
   {
     "id": "examplenet",
     "name": "Example Network",
     "type": "network",
     "params": ["exclickid"],
     "hosts": ["track.examplenet.example"],
     "source": "https://docs.examplenet.example/tracking-parameters"
   }
   ```

   | Field | Rules |
   | --- | --- |
   | `id` | Lowercase letters, digits and single dashes. Never rename an existing id; users filter on it. |
   | `name` | The name people know the service by. |
   | `type` | `network` (affiliate network or sub-network), `cashback` (cashback site), `coupon` (coupon site or extension) or `generic` (parameters not tied to one company). |
   | `params` | Click-ID query parameter names, lowercase. Use `[]` if none. A name may appear under one entry only. |
   | `hosts` | Redirect or site domains, bare and lowercase, no `www.`, no path. Subdomains match automatically, so list `examplenet.example`, not `click.examplenet.example`, unless only that subdomain is a redirector. |
   | `source` | Optional but strongly preferred for new entries: an `https` link to public documentation that shows the parameter or domain. |

2. Regenerate the TypeScript module and run the tests:

   ```sh
   npm run data
   npm test
   ```

   `npm run data` validates the JSON (duplicate ids, params or hosts fail) and rewrites `src/networks.generated.ts`. Commit both files.

3. In the pull request, say **how you know**: link the network's public documentation, or describe the redirect you observed (for example "clicking a publisher link goes through `go.examplenet.example` and lands with `?exclickid=`").

### What we will not merge

- Parameters that are not affiliate click IDs: `gclid`, `fbclid`, `msclkid`, `utm_source` and other advertising or analytics parameters. Paid search is not an affiliate referral.
- Very short or common parameter names (`id`, `ref`, `src`) that would fire on ordinary store URLs. If a network really uses one, open an issue first so we can discuss scoping it.
- Real tracking links, publisher IDs, click IDs or merchant account numbers, in data, tests or examples. Use `example.com`, `shop.example` and made-up values.
- Data copied from a private or licensed list. Only add what is publicly documented or what you observed yourself.

## Code changes

- TypeScript strict, ESM, no runtime dependencies. If a change needs a dependency, open an issue first.
- Every behaviour change needs a test in `test/`.
- Keep the public API small. New options are easier to accept than new exports.
- Add a line under "Unreleased" in `CHANGELOG.md`.

## Commit and PR style

Short imperative subject ("Add Example Network click ID"), and one topic per pull request. By contributing you agree that your contribution is licensed under the MIT licence of this project.

Please follow the [Code of Conduct](CODE_OF_CONDUCT.md).

## Response times

This project is maintained by a small team. We read every issue and pull request, but replies are best effort and can take a few days. Small, focused pull requests with a test are the quickest to review and merge. For a security problem, follow [SECURITY.md](SECURITY.md) instead of opening an issue.
