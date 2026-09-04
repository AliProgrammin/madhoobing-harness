---
id: F022
title: ORBIT-7: tests for the action set, the signature, one delivery and a failing endpoint
milestone: M6
blocked-by: [F020, F021]
waiting-on:
owner: agent
---

## Goal

The signature, the action set, one real delivery and a failing endpoint are proven by tests that run in `npm run test` and `npm run test:integration`.

## Done when

- [ ] Unit, `lib/webhooks.test.ts`: `signWebhookBody` returns `sha256=` plus the hex HMAC-SHA-256 that `node:crypto` computes for the same secret and body; a different secret or a different body gives a different value.
- [ ] Integration, `server/webhooks.integration.test.ts`, with the fixtures in `test/integration/fixtures.ts`: an ADMIN of the workspace creates a webhook and gets the secret once; `listWebhooks` returns the row without the secret; `deleteWebhook` removes it; a MEMBER is denied on create, list and delete with `expectDenied`; an admin of workspace A cannot list or delete a webhook of workspace B.
- [ ] Integration, fan-out: with `@/lib/import/queue` mocked so `send` is captured, `createIssue` by a member enqueues exactly one job for a webhook subscribed to issue.created, none for a webhook subscribed only to issue.moved, none for an inactive webhook, and none for a webhook of another workspace. The job payload carries the issue key, the event and the actor.
- [ ] Integration, one delivery: a `node:http` server on an ephemeral port receives one POST from `deliverWebhook`; the body parses as JSON with the issue key and event; `X-Orbit-Signature` equals `signWebhookBody(secret, rawBody)`; the row then has lastDeliveryOk true and lastDeliveryStatus 200.
- [ ] Integration, failing endpoint: a local server that always answers 500 receives four requests (one attempt and three retries, with `backoffMs` set to a few milliseconds); the row then has lastDeliveryOk false, lastDeliveryStatus 500 and a non-empty lastDeliveryError.
- [ ] `npm run test`, `npm run test:integration` and `npm run actions:check` exit 0.

## Notes

The integration setup truncates every public table after each test, so the new `webhook` table is covered without a change to `test/integration/setup.ts`. `expectDenied` lives in `test/integration/expect-denied.ts`.

## Checks

- 2026-09-03 green: npx vitest run lib/webhooks.test.ts (2 passed), npm run test:integration -- server/webhooks.integration.test.ts (8 passed), npx eslint lib/webhooks.test.ts server/webhooks.integration.test.ts

## Commits

- 867be95 test(webhooks): action set, signature, one delivery and a failing endpoint (F022, ORBIT-7)
