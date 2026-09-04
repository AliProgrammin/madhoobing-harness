---
id: C005
title: ORBIT-8: CLI transcript of one project token accepted on its project and refused on another
milestone: M7
blocked-by: [F024]
waiting-on:
owner: agent
---

## Goal

Local-run evidence that one project token is accepted on its project and refused on another.

## Done when

- [ ] On a local production build on a port, a CLI transcript shows a PAT pinned to one project of MAIN: `issue.get` and `issue.comment` on that project's issue succeed, `issue.list` shows only that project, and `issue.get` and `issue.create` on a second project of MAIN are refused with `denied` and the scoped-token message.
- [ ] The same transcript shows a workspace-pinned PAT reaching an issue in both projects.
- [ ] The transcript is saved as `.factory/artifacts/C005-orbit8-project-token-transcript.md`.
- [ ] The transcript reminds the reader that a PAT skips 2FA, and names how the tokens were minted.

## Notes

Reuse the local-run recipe from ORBIT-6 and ORBIT-7. MAIN has one project (ENG) after the seed; create a second one with `project.create` from the admin PAT in the transcript. Mint the project token with `createToken` from `lib/api-tokens.ts` or through the settings action.

## Checks

- 2026-09-03 green: orbit issue.get / issue.comment / issue.list / project.list with the ENG token: accepted on ENG, orbit issue.get / issue.create / issue.list --project-key OPS, space.list, page.list, user.list with the ENG token: refused, exit 1, POST /api/v1/actions/issue.get on OPS-1 with the ENG token: HTTP 403 denied, workspace token: issue.get on ENG-1 and OPS-1 accepted

## Evidence

- 2026-09-03 .factory/artifacts/C005-orbit8-project-token-transcript.md
