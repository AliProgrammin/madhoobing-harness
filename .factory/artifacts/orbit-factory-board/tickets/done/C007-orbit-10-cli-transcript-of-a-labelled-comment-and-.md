---
id: C007
title: ORBIT-10: CLI transcript of a labelled comment and a screenshot of it rendered
milestone: M9
blocked-by: [F030]
waiting-on:
owner: agent
---

## Goal

Local-run evidence: a labelled comment from the CLI, and a screenshot of it rendered with the agent mark.

## Done when

- [ ] On a local production build on a port, a CLI transcript shows a token minted with an agent name posting a comment with `issue.comment`, and `issue.comments` returning the comment with `authorLabel` set, next to a comment from an unlabelled token with `authorLabel: null`.
- [ ] A headless browser screenshot of the issue page shows the labelled comment with the agent's name and the agent mark, next to the human comment, under `.factory/artifacts/C007-orbit10-labelled-comment.png`.
- [ ] The transcript is saved as `.factory/artifacts/C007-orbit10-agent-name-transcript.md`.
- [ ] The transcript names how the tokens were minted and reminds the reader that a PAT skips 2FA.

## Notes

Reuse the local-run recipe from ORBIT-6 to ORBIT-9, and the playwright-cli login as alice from the F025 check.

## Checks

- 2026-09-03 green: orbit issue.create / issue.comment with the labelled token, issue.comment with the plain token, issue.comments and issue.get read-back on http://localhost:3200, playwright-cli: signed in as alice, /issues/ENG-13 shows Release bot with the agent mark on the comment and in Created by

## Evidence

- 2026-09-03 .factory/artifacts/C007-orbit10-agent-name-transcript.md
- 2026-09-03 .factory/artifacts/C007-orbit10-issue-page-full.png (local only)
- 2026-09-03 .factory/artifacts/C007-orbit10-labelled-comment.png (local only)
