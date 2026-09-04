# verify-M6 — ORBIT-7 "Orbit pushes issue events to a webhook" (blind verification)

Verifier did not read tickets, plans, progress, git log or diffs. Only product code, tests, the running build on :3200, the pg-boss worker, the CLI, the HTTP surface and the database.

Logs saved next to this file:
- `verify-M6-cli-transcript.md` — full CLI/HTTP transcript of every command below (secrets and tokens redacted).
- `verify-M6-checks.log` — typecheck, lint, actions:check, unit tests.
- `verify-M6-integration.log` — integration suite.

Branch: `git rev-parse --abbrev-ref HEAD` -> `orbit-7-webhooks`. `git merge-base --is-ancestor main HEAD` -> yes (main is an ancestor).

## Verdict per "Ships when" line

### 1. Actions defined once, admin only, on every surface, no bespoke route — HOLDS

- `lib/actions/defs/webhooks.ts` defines `webhook.create`, `webhook.list`, `webhook.delete` with `defineAction`, `scopes: ["admin"]`, each `run` delegating to `server/webhooks.ts` (`createWebhook`, `listWebhooks`, `deleteWebhook`). Registered in `lib/actions/defs/index.ts` (`...webhookActions`).
- Server side: all three call `requireCurrentWorkspaceAdmin()` (`lib/roles.ts:77`), which resolves the workspace from the session/token pin and runs `assertWorkspaceAdmin`. Workspace is never taken from input.
- No bespoke route: `grep -rli webhook app/api` -> nothing; `find app -path "*webhook*"` -> nothing.
- CLI: `orbit actions | grep webhook` lists all three; `orbit describe webhook.create` shows `scopes: admin` and the `--url` / `--events` fields.
- HTTP: `GET /api/v1/actions` lists `webhook.create` (scopes admin), `webhook.delete` (admin, destructive), `webhook.list` (admin, readOnly). `POST /api/v1/actions/webhook.list` with the admin PAT -> HTTP 200 with the rows. No token -> HTTP 401.
- MCP: `POST /api/mcp tools/list` -> 72 tools including `webhook_create` (required url, events), `webhook_delete` (required id), `webhook_list`; `tools/call webhook_list` returned the rows. `app/api/mcp/route.ts:154` builds tools from `listActions()`.
- Bassam: `lib/ai/bassam.ts:59` builds its tool config from `listActions()`, so the three actions reach it with no extra code.
- `npm run actions:check` -> "Action registry OK — 72 actions, 0 warning(s)".
- Denial (agent has no extra privilege):
  - bob@orbit.local (MEMBER of MAIN) with a PAT carrying scopes admin,issues:read,issues:write pinned to MAIN: `orbit webhook.list`, `webhook.create`, `webhook.delete` all -> "Workspace admin permission required." exit 1; `POST /api/v1/actions/webhook.list` -> HTTP 403 `{"error":"Workspace admin permission required.","code":"denied"}`.
  - alice@orbit.local (ADMIN of DESIGN, MEMBER of MAIN) with a PAT pinned to DESIGN: `webhook.list` -> `[]` while MAIN had two rows; `webhook.delete --id <MAIN hook>` -> "Webhook not found." exit 1. No user outside every workspace exists in the dev DB, so the cross-workspace case stands in for "outside the workspace".

### 2. Webhook row per workspace with url, secret, events, active, createdBy, last delivery status — HOLDS

- `prisma/schema.prisma:816` `model Webhook`: `workspaceId` (FK, cascade), `url`, `secret`, `events String[]`, `active` (default true), `createdById`/`createdBy` (SetNull), `lastDeliveryAt`, `lastDeliveryStatus Int?`, `lastDeliveryOk Boolean?`, `lastDeliveryError String?`, timestamps, index on workspaceId. Migration `prisma/migrations/20260904000000_webhooks/migration.sql` creates table `webhook` with the same columns.
- Direct DB read after the live run (secret shortened):
  - `{"workspace":"MAIN","url":"http://localhost:4001/hook","secret":"dde303…(64 chars)","events":[4 events],"active":true,"createdBy":"admin@orbit.local","lastDeliveryStatus":200,"lastDeliveryOk":true,"lastDeliveryError":null}`
  - `{"workspace":"MAIN","url":"http://localhost:4001/fail","events":["issue.moved"],"active":true,"lastDeliveryStatus":500,"lastDeliveryOk":false,"lastDeliveryError":"HTTP 500"}`
- `webhook.create` returns the secret once; `webhook.list` never returns it (checked in the transcript and in `server/webhooks.ts` select list).

### 3. Create/update/comment/move fan out through pg-boss, signed POST, three retries with backoff, status recorded, payload shape — HOLDS

- Code: `server/issues.ts` calls `fireIssueEvent` -> `enqueueIssueEvent` (`lib/webhooks.ts`) right after `recordAudit` in `createIssue` (issue.created), `updateIssue` (issue.updated, only when a field changed), `moveIssue` (issue.moved), `addComment` (issue.commented). `enqueueIssueEvent` queries active rows subscribed to the event and does `boss.send(WEBHOOK_QUEUE, job)` per row. `import-worker.ts:80` works `WEBHOOK_QUEUE` and calls `deliverWebhook`, which POSTs JSON with `x-orbit-signature: sha256=<hex HMAC-SHA-256(body, secret)>`, `x-orbit-event`, `x-orbit-delivery`, then retries after 2s, 8s, 32s (`DEFAULT_BACKOFF_MS`), updating `lastDelivery*` on the row after every attempt.
- Live run (receiver on :4001 verified the HMAC with the secret from `webhook.create`): after `issue.create`, `issue.update`, `issue.comment`, `issue.move` on ENG-10, the receiver logged four POSTs, all `sigOk: VALID`, `content-type: application/json`:
  - `issue.created` body: `issue.key ENG-10`, `actor admin@orbit.local`, `changed {}`
  - `issue.updated` changed: `{"title":{"from":"verify-M6 webhook probe","to":"… (updated)"},"priority":{"from":"MEDIUM","to":"HIGH"}}`
  - `issue.commented` changed: `{"commentId":"cmtm2rqgt…","body":"hello from verify-M6"}`
  - `issue.moved` changed: `{"from":"BACKLOG","to":"IN_PROGRESS"}`
  - `orbit webhook.list` afterwards: `lastDeliveryStatus 200, lastDeliveryOk true, lastDeliveryError null`.
- Failing endpoint live: second webhook to `/fail` (answers 500), one `issue.move`. Receiver log for the same delivery id `17f5a09c…`: attempts at 22:07:16.496, 22:07:18.506 (+2s), 22:07:26.522 (+8s), 22:07:58.532 (+32s) = 1 attempt + 3 retries with backoff. Row afterwards: `lastDeliveryStatus 500, lastDeliveryOk false, lastDeliveryError "HTTP 500"`. The healthy webhook's row stayed at 200/ok.

### 4. Tests: action set, signature, one delivery against a local http server, failing endpoint retried and recorded — HOLDS

- `lib/webhooks.test.ts` (unit): `signWebhookBody` equals `sha256=` + hex HMAC of body with secret; changes with secret and body.
- `server/webhooks.integration.test.ts` (real DB, pg-boss `send` captured):
  - action set: admin creates (secret once, events de-duplicated), lists without secret, deletes; member denied on all three; admin of workspace A cannot list/delete B's webhook; ftp URL, bad URL, empty events refused.
  - fan-out: `createIssue` enqueues exactly one job for the subscribed active webhook of that workspace (not for the moves-only, inactive, or other-workspace hooks); payload carries event, issue key, actor, workspace.
  - delivery: real `node:http` server on an ephemeral port receives one signed POST (`x-orbit-signature` equals `signWebhookBody(secret, raw)`), row records 200/ok.
  - failing endpoint (500): four hits, row records `false / 500 / "HTTP 500"`. Unreachable endpoint: row records error with null status.
- Results: unit `33 files, 372 tests passed`; integration `19 files, 215 tests passed` (see logs).

### 5. Every declared check green on orbit-7-webhooks from main — HOLDS

From `verify-M6-checks.log` / `verify-M6-integration.log`:
- `npm run typecheck` exit 0.
- `npm run lint` exit 0 — 0 errors, 4 pre-existing warnings in unrelated files (`.factory/cli.mjs`, `coverage/block-navigation.js`, `lib/import/config.ts`, `scripts/verify-audit-live.ts`).
- `npm run actions:check` exit 0, 72 actions, 0 warnings.
- `npm run test` 372/372 passed.
- `npm run test:integration` 215/215 passed.
- Build: `.next/BUILD_ID` dated Sep 4 01:03; `find server lib prisma -type f -newer .next/BUILD_ID` -> empty, so the build is newer than every source file in those dirs. The build on :3200 served all the calls above.
- Branch is `orbit-7-webhooks`, main is an ancestor.

### 6. Evidence: CLI transcript with harness ticket id in the filename — HOLDS

`.factory/artifacts/C004-orbit7-webhook-delivery-transcript.md` exists: whoami, describe, `webhook.create` (secret redacted), `issue.create` and `issue.move` with the receiver log showing `signature=VALID` for both deliveries, `webhook.list` with 200/ok, `webhook.delete`. This verification reproduced the same flow independently (`verify-M6-cli-transcript.md`).

## Outside the requirement — things noticed

1. **SSRF: any http(s) URL is accepted, including private and link-local addresses.** `webhook.create --url http://169.254.169.254/latest/meta-data` succeeded (row `cmtm2uvyw…`, deleted afterwards). The worker would POST signed issue data to that address. `redirect: "manual"` means redirects are not followed, which is good, but there is no block on loopback, RFC1918, or link-local targets, and no DNS re-check. Only workspace admins can register a URL, which limits the blast radius; still worth a decision (allow-list, deny private ranges, or document it as intended for self-hosted deployments — the local run itself needs localhost).
2. **A slow or dead endpoint can stall the queue.** Retries sleep inside the job (2+8+32 s plus up to 4x10 s timeouts, about 82 s worst case) and `import-worker.ts` uses `boss.work` with default concurrency, so one bad webhook delays every other delivery and any import job behind it. Not tested live; based on code reading.
3. **Order is not guaranteed, only timestamps.** Deliveries arrive one per poll (~2 s apart in the live run). `occurredAt` and `deliveryId` are in the body, so a receiver can order events; the retry sends identical bytes with the same `deliveryId`, so it can de-duplicate. Good, but not documented in the action summary.
4. **Events fire only when a change is recorded.** `issue.updated` is skipped when the patch changes nothing (consistent with audit). A status change made through `issue.update` fires `issue.updated`, not `issue.moved`; only the board move (`issue.move`) fires `issue.moved`. The action summaries do not say this.
5. **`active` has no action to flip it.** The row has `active`, `enqueueIssueEvent` honours it, but no action or UI sets it to false; only `webhook.delete` exists. Delivery failures do not auto-deactivate a hook either, so a dead endpoint is retried forever, 4 attempts per event.
6. **No UI.** Webhooks are reachable through CLI, HTTP, MCP and Bassam only. The requirement asked only for actions, so this is a note, not a gap.
7. **Secret-at-rest.** The secret is stored in plain text in the `webhook` table (needed to sign), and `updateIssue`'s `changed` for a description is `{"from":"(changed)","to":"(changed)"}` so no description text leaves; a comment body does leave in `issue.commented`. Expected, but the receiver URL owner sees comment text.
8. Lint carries 4 warnings unrelated to this work.

## Cleanup done

Deleted the three webhooks I created, the probe issue ENG-10, and the two PATs I minted (bob, alice). Receiver on :4001 stopped. `webhook` table left with 0 rows. Servers on :3200 and :3999 untouched.
