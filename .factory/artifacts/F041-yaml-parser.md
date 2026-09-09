# YAML parser patch proof

- `npm ci` completed with exit 0.
- `npm run typecheck` completed with exit 0.
- `npm test` completed with exit 0: 87 tests passed.
- `npm audit --omit=dev --json` completed with no known vulnerabilities.
- The advisory sample with 20,000 empty merge sources was rejected in 9 ms with `abnormal merge sequence size`.
- The lockfile selects js-yaml 3.15.2 under gray-matter and js-yaml 4.3.2 for build tools.
- The cloud runtime fast-forwarded to `fec8da1`, ran `npm ci`, passed typecheck and all 87 unit tests, built the web and desktop bundles, and reported zero production audit findings.

The patch changes only the two affected lockfile entries. It does not update unrelated packages.
