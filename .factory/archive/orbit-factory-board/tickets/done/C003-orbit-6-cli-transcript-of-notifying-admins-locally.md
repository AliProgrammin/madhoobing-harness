---
id: C003
title: ORBIT-6: CLI transcript of notifying admins locally
milestone: M5
blocked-by: []
waiting-on:
owner: agent
---

## Goal

Local-run evidence that an agent (CLI, via a PAT) escalates a blocker with `issue.notify_admins` and the admins receive the notification.

## Done when

- [ ] Against a local run (production build on a port, with the origin/auth caveat from ORBIT-5 handled), a CLI transcript shows `issue.notify_admins <key> "<message>"` succeed.
- [ ] The transcript confirms the `For the admins: <message>` comment is on the issue and a notification was created for an admin recipient (e.g. `issue.comments` read-back and/or a notifications read).
- [ ] The transcript is saved under `.factory/artifacts/` with the harness ticket id in the filename, e.g. `C003-orbit6-notify-admins-transcript.md`.
- [ ] Reminder in the transcript: the admin account has 2FA — use a non-2FA member account or a PAT for the run.

## Notes

- Reuse the ORBIT-5 local-run recipe: `NEXT_PUBLIC_APP_URL=http://localhost:<port>` build + `PORT=<port>` `next start`, PAT minted via `lib/api-tokens.ts` pinned to the workspace with `issues:write`.
- A member can call `notify_admins` (the fan-out goes to admins); the CLI run may use a member account so the acting user is not an admin.
- Never commit `.factory/`.

## Checks

- 2026-09-03 green: orbit whoami / issue.create / issue.notify_admins / issue.comments against http://localhost:3200 (production build), prisma read of notifications for ENG-176: one row, recipient admin@orbit.local, listNotifications(5) as the admin via runAsActor returns the row

## Evidence

- 2026-09-03 .factory/artifacts/C003-orbit6-notify-admins-transcript.md
