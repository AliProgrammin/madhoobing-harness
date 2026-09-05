---
id: F031
title: Attach selected evidence to AIPick tickets
milestone:
blocked-by: []
waiting-on:
owner: codex-evidence
---

## Goal

Give factory agents the ability to attach useful images, videos, and reports as evidence on the matching AIPick ticket. Keep Orbit code, UI, and schema unchanged.

## Done when

- [x] An agent can select evidence through the existing ticket evidence record. Media is optional and serves the acceptance criteria.
- [x] Selected supported files reach the matching AIPick ticket and open for its authorized users. A real image upload is proved end to end.
- [x] A repeated event or bridge restart does not upload the same unchanged evidence twice.
- [x] Missing, unsupported, oversized, or inaccessible files produce a clear failure record, not a false attachment claim.
- [x] Uploads read only selected evidence under the project's artifact directory. Paths outside it and symlink escapes are rejected.
- [x] Tests cover the chosen transport and failures. Orbit source and schema remain unchanged.

## Notes

2026-09-05 preflight: the live Orbit action catalog was read from the runner using the configured token. That token includes attachments:write, but the catalog exposes only attachment.list and attachment.url. It exposes no attachment.create or attachment.confirm. Both the local and GitHub main sources agree. Archived ORBIT-1 work added the upload actions on a separate branch; those actions are not in the live catalog.

The existing browser upload uses an authenticated web session and server actions, not the bridge token. The inspected main source accepts images and reports up to 25 MB and does not list MP4 or WebM. Verify deployed limits before promising video attachments.

The user chose native attachments through the existing upload UI. Add a persistent Chromium profile on the existing EC2 runner, with a loopback browser-control endpoint and a loopback login view through the existing authenticated cloud Harness preview. Install the browser dependencies there. Deploy only the bridge and browser service. The user signs in as Factory; do not read their password or cookies. Use an AIPick proof issue for a real PNG upload after sign-in, with no agent implementation dispatched. Do not change Orbit code or deploy the old Orbit branch.

## Evidence

- 2026-09-05 .factory/artifacts/F031-verification.md - Checks and the remaining live proof

2026-09-05 implementation: the bridge now selects evidence through the CLI, uses the persistent Factory browser for native uploads, confirms READY through the read API, and keeps receipts across restarts. It retries failures without stopping other selected files. A content hash names each attachment. Source review passed after four fixes. The bridge and browser services are active on the existing runner. Only the harness evidence parser was refreshed in the registered codebases; Orbit application source and schema were not changed. A live image upload still waits on the Factory browser sign-in.

## Checks

- 2026-09-05 green: node --test factory-bridge/test/*.test.mjs, node --test --test-name-pattern='evidence|artifact' madhoob-harness/test/factory.test.mjs, node --test factory-bridge/test/browser-proof.mjs, bash -n factory-bridge/evidence-browser.sh, git diff --check
- 2026-09-05 green: npm test

## Commits

- 644cb9d F031: Attach selected evidence through the Orbit browser

2026-09-05 live proof passed on AIPICK-5. Factory uploaded the PNG through the deployed browser uploader. READY was confirmed. A fresh uploader returned the same ID with one attachment. A Factory-authenticated download returned HTTP 200 and bytes identical to the source. All Done when items are now met. See F031-verification.md.
