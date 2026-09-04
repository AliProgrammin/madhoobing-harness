---
id: B001
title: ORBIT-7: decide which targets a webhook may point at (private and link-local URLs are accepted today)
milestone: M6
blocked-by: []
waiting-on: Which targets may a webhook point at? Today webhook.create accepts any http(s) URL, including loopback, private and link-local addresses like the AWS metadata service. Options: deny private ranges in production with a development escape, an allow-list, or keep it open for self-hosted installs.
owner: agent
---

## Goal

A product decision on which URLs `webhook.create` accepts, then the guard that enforces it.

## Done when

- [ ] The decision is recorded in `.factory/memory.md`: deny loopback, RFC1918 and link-local targets in production, or an allow-list, or accept any http(s) URL as intended for self-hosted installs.
- [ ] `createWebhook` in `server/webhooks.ts` enforces it, with a test in `server/webhooks.integration.test.ts` that proves a refused target. The integration tests and the local run use 127.0.0.1, so a denial of loopback needs an escape for development.

## Notes

Found by the blind verification of M6 (.factory/artifacts/verify-M6.md, finding 1): `webhook.create --url http://169.254.169.254/latest/meta-data` succeeded. Only a workspace admin can create a webhook, redirects are not followed, and only the HTTP status comes back to the row, so the exposure is a blind POST from the worker to any address it can reach, including the ECS task metadata service.
