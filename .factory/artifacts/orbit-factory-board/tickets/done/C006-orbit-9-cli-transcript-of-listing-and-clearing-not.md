---
id: C006
title: ORBIT-9: CLI transcript of listing and clearing notifications locally
milestone: M8
blocked-by: [F027]
waiting-on:
owner: agent
---

## Goal

Local-run evidence that an agent lists and clears its notifications from the CLI.

## Done when

- [ ] On a local production build on a port, a CLI transcript shows notifications created for Bob (an assignment and a comment on his issue, made by the admin's token), then Bob's token running `notification.list`, `notification.read --ids ...`, and `notification.list` again with the rows marked read.
- [ ] The transcript shows the issue key, the type, the actor and the text on each row, and `nextCursor` behaviour with a small limit.
- [ ] The transcript is saved as `.factory/artifacts/C006-orbit9-notifications-transcript.md`.
- [ ] The transcript names how the tokens were minted and reminds the reader that a PAT skips 2FA.

## Notes

Reuse the local-run recipe from ORBIT-6 to ORBIT-8. Mint Bob's token with the new scopes through `createToken` from `lib/api-tokens.ts`.

## Checks

- 2026-09-03 green: orbit notification.list --limit 2, --cursor, notification.read --ids, notification.list with Bob's token on http://localhost:3200, issue.create / issue.comment / issue.update with the admin token created the notifications

## Evidence

- 2026-09-03 .factory/artifacts/C006-orbit9-notifications-transcript.md
