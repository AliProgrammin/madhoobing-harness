---
id: M6
title: Orbit pushes issue events to a webhook (ORBIT-7)
requires: [F019, F020, F021, F022]
---

## Goal

An external agent no longer polls issue.list every minute. A workspace admin registers a webhook through one action set, and Orbit POSTs each issue event to it as signed JSON, with retries, through the existing pg-boss queue.

## Ships when

- [x] `webhook.create`, `webhook.list` and `webhook.delete` exist once in `lib/actions/defs/webhooks.ts`, admin only, and reach every surface (Bassam, MCP, `/api/v1/actions/*`, the `orbit` CLI) with no bespoke API route.
- [x] A `Webhook` row per workspace holds url, secret, events (issue.created, issue.updated, issue.commented, issue.moved), active, createdBy and the last delivery status.
- [x] Issue create, update, comment and move in `server/issues.ts` fan out through pg-boss in `lib/webhooks.ts`: a POST of the event as JSON with `X-Orbit-Signature` (HMAC SHA-256 of the body with the secret), retried three times with backoff, with the last delivery status recorded on the row. The payload carries the issue key, the event, the actor and the changed fields.
- [x] Tests cover the action set, the signature, one delivery against a local http server in the integration suite, and a failing endpoint retried and recorded.
- [x] Every declared check is green (typecheck, lint, actions:check, unit, integration, next build) on branch `orbit-7-webhooks` from `main`.
- [x] Evidence: a CLI transcript of creating a webhook and receiving one delivery on a local run, under `.factory/artifacts` with the harness ticket id in the filename.

## Evidence

- 2026-09-03 .factory/artifacts/verify-M6.md - Blind verification: all six Ships-when lines hold

## Parked findings

From the blind verification on 2026-09-04 (.factory/artifacts/verify-M6.md). None breaks a "Done when" line. Finding 1 became ticket B001, which waits on the user.

- A dead endpoint can stall the queue: retries sleep inside the job (up to about 82 seconds with timeouts) and the worker uses the default concurrency, so one bad webhook delays other deliveries and import jobs.
- Deliveries are ordered by the worker's poll, about two seconds apart. The body carries occurredAt and deliveryId (a retry reuses the id), so a receiver can order and de-duplicate. Not documented in the action summaries.
- Event semantics are not documented: a status change through issue.update fires issue.updated, not issue.moved. A no-op update fires nothing.
- `active` cannot be flipped from any action, and failures never deactivate a webhook. A dead endpoint is tried four times per event forever.
- No UI for webhooks. The Orbit ticket asked for actions only.
- The secret is stored in clear (HMAC needs it). Comment bodies leave in issue.commented; description text does not.
- Lint carries four warnings in unrelated files.

Proof rounds: 1
