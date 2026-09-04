---
id: C004
title: ORBIT-7: CLI transcript of creating a webhook and receiving one delivery locally
milestone: M6
blocked-by: [F020, F021]
waiting-on:
owner: agent
---

## Goal

Local-run evidence that an admin registers a webhook from the CLI and a local receiver gets one signed delivery for an issue event.

## Done when

- [ ] On a local production build on a port, with the pg-boss worker (`npm run import-worker`) running and a small local receiver started from a script in the scratchpad, a CLI transcript shows `webhook.create` succeed and return the secret once.
- [ ] The transcript shows an `issue.create` (or another subscribed event) followed by the receiver's log of one POST: the event, the issue key, and the signature header verified against the secret.
- [ ] `webhook.list` afterwards shows lastDeliveryOk true and lastDeliveryStatus 200, and no secret.
- [ ] The transcript is saved as `.factory/artifacts/C004-orbit7-webhook-delivery-transcript.md`.
- [ ] The transcript reminds the reader that the admin account has 2FA, and that a PAT with the admin scope was minted for the run.

## Notes

Reuse the ORBIT-5 and ORBIT-6 local-run recipe: `NEXT_PUBLIC_APP_URL=http://localhost:<port>` and `BETTER_AUTH_URL` set to the same origin for the build and for `next start`; the PAT minted with `createToken` from `lib/api-tokens.ts` for the admin user, pinned to MAIN, scopes admin and issues:write. The worker needs `DATABASE_URL` from `.env`. Never commit `.factory/`.

## Checks

- 2026-09-03 green: webhook.create / issue.create / issue.move / webhook.list / webhook.delete against http://localhost:3200 with the worker running, receiver log: two POSTs, signature=VALID, events issue.created and issue.moved

## Evidence

- 2026-09-03 .factory/artifacts/C004-orbit7-webhook-delivery-transcript.md
