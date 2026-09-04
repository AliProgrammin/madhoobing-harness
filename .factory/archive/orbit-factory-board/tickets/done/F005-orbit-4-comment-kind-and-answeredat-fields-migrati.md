---
id: F005
title: ORBIT-4: Comment.kind and answeredAt fields + migration
milestone: M3
blocked-by: []
waiting-on:
owner: agent
---

## Goal

The `Comment` model distinguishes questions from plain remarks and records when a question was answered.

## Done when

- [ ] `model Comment` in prisma/schema.prisma has `kind CommentKind @default(TEXT)` and `answeredAt DateTime?`, plus a `enum CommentKind { TEXT QUESTION }`.
- [ ] A timestamped migration under `prisma/migrations/` adds `kind` (default TEXT) and nullable `answeredAt` to the `comment` table, in the style of the others.
- [ ] Existing comment writes (wiki `server/pages.ts`, issue `addComment`) still work unchanged — `kind` defaults to TEXT.
- [ ] `npm run db:deploy` applies the migration cleanly.

## Notes

- `model Comment` at prisma/schema.prisma:643; `@@map("comment")`.
- Latest migration `20260903090000_project_repo_and_staging_url`; use a fresh `YYYYMMDDHHMMSS_` prefix.
- Wiki path (`server/pages.ts:250`) passes no `kind`, so TEXT default keeps it intact.

