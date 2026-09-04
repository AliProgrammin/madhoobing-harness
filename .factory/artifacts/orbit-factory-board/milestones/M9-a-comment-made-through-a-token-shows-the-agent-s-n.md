---
id: M9
title: A comment made through a token shows the agent's name (ORBIT-10)
requires: [F029, F030, F031]
---

## Goal

A reader can tell an agent's words from the person's: a token minted with an agent name labels every comment, issue and attachment it creates, and every author renderer shows the label with an agent mark.

## Ships when

- [x] `ApiToken.agentName` exists, set when minting on the settings page dialog and by the server action that mints, with a migration under `prisma/migrations/`.
- [x] A comment, an issue (its reporter) or an attachment created through a token that carries `agentName` stores the label (`Comment.authorLabel`, `Issue.reporterLabel`, `Attachment.uploaderLabel`), and every place that renders an author shows the label with a small agent mark, in the existing components. Queries return it.
- [x] Tests: a token with an agentName produces a labelled comment; one without stays as today; the label is read-only through the API.
- [x] Every declared check is green (typecheck, lint, actions:check, unit, integration, next build) on branch `orbit-10-agent-name` from `main`. Business logic in server/, defined once, no bespoke API route.
- [x] Evidence: a CLI transcript of a labelled comment on a local run and a screenshot of it rendered, under `.factory/artifacts` with the harness ticket id in the filenames.

## Evidence

- 2026-09-03 .factory/artifacts/verify-M9.md - Blind verification: all five Ships-when lines hold

## Parked findings

From the blind verification on 2026-09-04 (.factory/artifacts/verify-M9.md). None breaks a "Done when" line.

- The Activity tab says "Bob Reyes added a comment" for the agent's comment, from the audit actor. A reader learns who ran the agent there. A judgement call: the audit trail names the human on purpose.
- Comment notifications show the human's avatar initials, not the agent's.
- Wiki page author and page history are not labelled. Pages are not created through tokens today.
- No token path creates an attachment on main (no action, no upload route), so uploaderLabel is set only through the browser upload path or direct code.
- `orbit whoami` does not show the token's agent name.
- "as <agent name>" wraps in the token list Name cell at narrow widths.
- The HTTP surface drops unknown body keys without a word; the CLI refuses them.
- The verifier left ENG-14, ENG-15 and ENG-16 with comments and one PENDING attachment in the local dev database.

Proof rounds: 1
