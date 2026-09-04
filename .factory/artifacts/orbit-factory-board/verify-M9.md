# Verify M9 (ORBIT-10): a comment made through a token shows the agent's name

Blind verification, 2026-09-04. Branch orbit-10-agent-name, server at http://localhost:3200 (production build, local dev DB).
All logs and screenshots are under .factory/artifacts/ with the prefix verify-M9-.

## Verdicts

| # | Ships when | Verdict |
|---|-----------|---------|
| 1 | ApiToken.agentName, set by the settings dialog and the minting server action, with a migration | holds |
| 2 | Labels stored for comment, issue reporter, attachment; every author renderer shows the label with an agent mark; queries return it | holds (one judgement call, see Observations A) |
| 3 | Tests: labelled comment; unlabelled stays as today; label is read-only through the API | holds |
| 4 | typecheck, lint, actions:check, unit, integration, next build green; branch from main; logic in server/, no bespoke route | holds |
| 5 | Evidence: CLI transcript and screenshot under .factory/artifacts with the harness ticket id in the names | holds |

## 1. ApiToken.agentName, dialog, server action, migration - holds

- prisma/schema.prisma line 234: `agentName String?` on ApiToken. Also Issue.reporterLabel (327), Comment.authorLabel (658), Attachment.uploaderLabel (754).
- prisma/migrations/20260904020000_agent_name_labels/migration.sql adds the four nullable TEXT columns. Integration run printed "23 migrations found ... No pending migrations to apply."
- server/api-tokens.ts createApiToken: zod `agentName: z.string().trim().max(80).nullish()`, passed to lib/api-tokens.ts createToken as `agentName: data.agentName || null`, and written to the audit metadata.
- components/settings/create-token-dialog.tsx has an "Agent name" input (id token-agent-name, placeholder "Optional, e.g. Release bot", maxLength 80) and sends `agentName: agentName.trim() || null`.
- Live: signed in as Alice, opened /settings/tokens, Create token, filled Name "verify-M9 dialog token" and Agent name "Verify M9 agent", submitted. The list shows "verify-M9 dialog token  as Verify M9 agent" (verify-M9-token-dialog.png, verify-M9-token-list.png). DB row (verify-M9-db-tokens.log): `{"name":"verify-M9 dialog token","agentName":"Verify M9 agent","user":{"email":"alice@orbit.local"}}`. I deleted that token afterwards.

## 2. Labels stored and rendered, queries return them - holds

Storage (code): server/issues.ts createIssue `reporterLabel: agentLabel()` and addComment `authorLabel: agentLabel()`; server/pages.ts addPageComment `authorLabel: agentLabel()`; lib/attachments-core.ts createAttachmentForUser `uploaderLabel: agentLabel()`. `agentLabel()` (lib/actor-context.ts) reads the actor's agentName from AsyncLocalStorage; it is null for a cookie session. lib/api-auth.ts puts `verified.agentName` in the actor for every token-authenticated call (HTTP, MCP, CLI).

Storage (live, verify-M9-cli-transcript.log and verify-M9-db-probe.log):
- Bot token (agent name "Release bot") `issue.create` -> ENG-14 with `"reporterLabel": "Release bot"`, reporter Bob Reyes.
- Bot token `issue.comment` on ENG-14 (CLI, HTTP, MCP tools/call): all three rows have `authorLabel: "Release bot"`, authorName "Bob Reyes".
- Plain token (same Bob, no agent name) `issue.comment` (CLI and HTTP): `authorLabel: null`.
- Cookie session (Alice, browser textbox on ENG-14): `authorLabel: null`, authorName "Alice Ng".
- Plain token `issue.create` -> ENG-15 with `"reporterLabel": null`.
- Wiki page comment through a labelled token (page.comment on "Welcome to Product Docs"): DB row `{"authorLabel":"Probe A","author":{"name":"Bob Reyes"}}`, action output `"author":"Bob Reyes","authorLabel":"Probe A"`.
- Attachment through a labelled actor (createAttachmentForUser inside runAsActor with agentName "Probe A"; the S3 presign worked locally): DB row `{"status":"PENDING","uploaderLabel":"Probe A","uploader":{"name":"Bob Reyes"}}`; `attachment.list` returns `"uploadedBy":"Bob Reyes","uploaderLabel":"Probe A"`.

Label is the token's agent name at the time of the write (verify-M9-db-probe.log, ENG-16): comment 1 written while token agentName = "Probe A" -> authorLabel "Probe A"; token renamed in DB to "Probe B", comment 2 -> "Probe B"; agentName cleared to null, comment 3 -> null. The issue's reporterLabel stayed "Probe A". Nothing is re-derived from the token later.

Queries: lib/queries/issues.ts (IssueSummary.reporterLabel, IssueComment.authorLabel), lib/queries/pages.ts (page comment authorLabel), lib/queries/attachments.ts (uploaderLabel). `issue.get`, `issue.comments`, `page.comment`, `attachment.list` outputs above all carry the field.

Rendering: components/author-name.tsx `AuthorName` shows the label plus a lucide `Bot` icon, sr-only text "agent", and title "Agent, run by <human>". It is used in:
- components/issues/issue-comments.tsx (comment author; avatar image suppressed, initials from the label),
- components/issues/issue-detail.tsx (Created by),
- components/ai/renderers/issue-card.tsx (Bassam "Raised by"),
- components/wiki/page-comments.tsx (page comment author),
- components/attachments/attachment-list.tsx (uploader).
Live (Playwright as Alice): ENG-13 shows "Release bot [bot icon]" on the labelled comment, "Bob Reyes" on the plain one, and Created by "Release bot [bot icon]" (verify-M9-eng13.png; accessibility tree: `generic "Agent, run by Bob Reyes": text: Release bot; generic: agent`). ENG-14 shows six comments: Release bot x3 with the mark, Bob Reyes x2 and Alice Ng without (verify-M9-eng14-mixed-full.png). ENG-16 shows "Probe A" and "Probe B" comments with the mark and Created by "Probe A" (verify-M9-eng16-probe.png). The wiki page comment rendered as "Probe A" with the mark (verify-M9-wiki-page-comment.png; snapshot line `generic "Agent, run by Bob Reyes": text: Probe A`).
Grep of components/app/lib for reporter/author/uploader name renderers found no other comment, reporter or uploader renderer that still shows the human's name. See Observations A and B for adjacent surfaces.

## 3. Tests - holds

- lib/api-tokens.test.ts: createToken stores agentName; verifyToken returns agentName. `npx vitest run lib/api-tokens.test.ts` -> 26 passed.
- lib/actions/agent-label.integration.test.ts (real DB): labelled token -> labelled comment and `issue.comments` returns it; labelled issue.create -> reporterLabel and `issue.get` returns it; labelled attachment; unlabelled token and cookie session -> null; `authorLabel`/`reporterLabel` passed to issue.comment, issue.create and issue.update are ignored. `npx vitest run --config vitest.integration.config.ts lib/actions/agent-label.integration.test.ts` -> 5 passed.
- Live read-only probe: HTTP `issue.comment` with `"authorLabel":"Fake bot"` in the body through the plain token -> row authorLabel null; through the bot token -> "Release bot" (the token's name, not the input). HTTP `issue.create` with `"reporterLabel":"Fake bot"` through the plain token -> ENG-15 reporterLabel null. The CLI rejects `--author-label` as an unknown field (`orbit describe issue.comment` lists only --key and --body).

## 4. Checks, branch, architecture - holds

- `git rev-parse --abbrev-ref HEAD` -> orbit-10-agent-name; `git merge-base --is-ancestor main HEAD` -> exit 0.
- typecheck EXIT 0 (verify-M9-typecheck.log).
- lint EXIT 0, 4 warnings, all pre-existing and outside this feature (.factory/cli.mjs, coverage/, lib/import/config.ts, scripts/verify-audit-live.ts) (verify-M9-lint.log).
- actions:check: "Action registry OK - 69 actions, 0 warning(s)" EXIT 0 (verify-M9-actions-check.log).
- unit: 32 files, 372 tests passed, EXIT 0 (verify-M9-unit.log).
- integration: 19 files, 212 tests passed, EXIT 0 (verify-M9-integration.log).
- build: .next/BUILD_ID mtime 1788476306 (Sep 4 01:58). The only file under server/, lib/, components/, app/, prisma/ newer than it is lib/actions/agent-label.integration.test.ts (mtime 1788476327, 21 s later), a test file that is not part of the Next build. The newest non-test source file is lib/queries/pages.ts at 1788476261, older than BUILD_ID.
- Business logic is in server/issues.ts, server/pages.ts, server/api-tokens.ts and lib/attachments-core.ts; the actions (issue.comment, issue.create, page.comment) delegate to them. No new route under app/api for this feature (only the pre-existing attachments/[id]/raw). No action declares a label input.

## 5. Evidence with the harness ticket id - holds

.factory/artifacts/C007-orbit10-agent-name-transcript.md (CLI transcript of ENG-13: labelled comment with authorLabel "Release bot", plain comment null, reporterLabel, and the CLI refusing --author-label), C007-orbit10-labelled-comment.png (issue page: "Release bot" with the mark on the comment and in Created by, "Bob Reyes" on the plain comment - I viewed it and it matches), C007-orbit10-issue-page-full.png. The ENG-13 data in those files matches what the live server returns today.

## Observations outside the requirement

A. Activity tab still names the human. On ENG-13 the Activity tab reads "Bob Reyes created this issue" and "Bob Reyes added a comment" for the bot's comment (server/activity.ts uses the audit row's actor name; components/issues/issue-activity.tsx). This is the audit trail, so showing the real person is defensible, but a reader who opens Activity can tell the agent's comment came from Bob. Judgement call for the triager; I did not count it against ship line 2.

B. Notifications show the human's avatar. A COMMENTED notification for a labelled comment has title "New comment on ENG-14" (no name) but the avatar initials are the actor's (components/notifications/notification-item.tsx uses notification.actor.name). Minor.

C. Wiki page author is not labelled. A page created through a labelled token shows the human as author in components/wiki/page-detail.tsx and page history. Not in the requirement (comment, issue, attachment only).

D. No token path can upload an attachment. There is no attachment.create action and no upload route for tokens; only the cookie server action createAttachment exists. The label code and the integration test cover createAttachmentForUser directly, and my probe used it inside runAsActor. An agent cannot create an attachment today, so uploaderLabel cannot be set from a real token call yet.

E. `orbit whoami` does not report the token's agent name, so an agent cannot see what label it will post under. Cosmetic.

F. In the token list the "as <agent name>" text wraps inside the narrow Name cell (verify-M9-token-list.png). Cosmetic.

G. An unknown key in an HTTP action body (e.g. authorLabel) is silently dropped rather than rejected; the CLI rejects it. Consistent with the existing zod input handling; harmless for this feature.

## Data I left behind

Issues ENG-14, ENG-15, ENG-16 in project ENG (probe issues with their comments and one PENDING attachment on ENG-16) - kept as evidence. I deleted the two tokens I minted and my wiki page comment.
