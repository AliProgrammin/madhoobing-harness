---
id: F001
title: Attachments: attachment.create and attachment.confirm actions (ORBIT-1)
milestone: M1
blocked-by: []
waiting-on:
owner: agent
---

## Goal

An external agent can start and finish attaching a file to an issue, through
the same server flow the UI upload uses.

## Done when

- [ ] attachment.create is an action in lib/actions/defs/attachments.ts: input issueKey (or pageId), filename, contentType, size; it delegates to createAttachment in server/attachments.ts and returns { attachmentId, uploadUrl }; scope attachments:write
- [ ] attachment.confirm is an action in lib/actions/defs/attachments.ts: input attachmentId; it delegates to confirmAttachment in server/attachments.ts; scope attachments:write
- [ ] MAX_ATTACHMENT_SIZE is 50 MB in lib/attachments-core.ts and lib/attachments/upload-client.ts, and the schema error message says the 50 MB limit
- [ ] ALLOWED_CONTENT_TYPES accepts png, jpg, webm, mp4, md, txt, log and pdf (existing accepted types stay)
- [ ] A unit test proves attachment.create rejects a disallowed type and a file over 50 MB
- [ ] A unit test proves attachment.create returns { attachmentId, uploadUrl } for a valid png
- [ ] actions:check, typecheck, lint, unit, integration and next build are all green
- [ ] No bespoke API route was added; business logic stays in server/attachments.ts and lib/attachments-core.ts

## Notes

Part of ORBIT-1. F002 depends on this. Business logic already exists in
server/attachments.ts and lib/attachments-core.ts; this ticket exposes it as
agent actions and raises the size cap / widens the allowed types.

## Checks

- 2026-09-03 green: npm run typecheck, npx vitest run lib/attachments-core.test.ts, npm run actions:check, npx eslint lib/actions/defs/attachments.ts lib/attachments-core.ts lib/attachments/upload-client.ts lib/utils.ts lib/attachments-core.test.ts, npx vitest run --config vitest.integration.config.ts server/attachments.integration.test.ts app/api/attachments/[id]/raw/route.integration.test.ts

## Commits

- a870e0c feat(attachments): agent attachment.create/confirm actions (F001, ORBIT-1)
