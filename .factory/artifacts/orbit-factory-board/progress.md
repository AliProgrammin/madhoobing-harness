# Progress

The latest report is at the top. Each one says what you asked for and where it stands.

## 2026-09-04 02:09 - C007
You asked for: ORBIT-10: a comment made through a token shows the agent's name
- Done. A token can be minted with an agent name, in the settings dialog or through the server action. A comment, an issue or an attachment created through that token stores the name, the API returns it, and every author renderer shows it with a small agent mark: issue comments, the Created by field, attachments, page comments and the Bassam issue card. A plain token and the browser keep the person's name.
- A blind verifier checked the whole milestone on a local production build, through the CLI, the HTTP API, MCP and a headless browser, and found that all five Ships-when lines hold. Typecheck, lint, the action registry check, 372 unit tests, 212 integration tests and the production build are green.
- Branch orbit-10-agent-name is pushed with three code commits on main and no harness file.
- Needs you: nothing blocks. Parked for a decision: the Activity tab still names the human who ran the agent, from the audit trail. Also parked: notifications show the human's initials, and there is no token path that creates an attachment on main yet.

## 2026-09-04 02:00 - C007
You asked for: A comment made through a token shows the agent's name (ORBIT-10)
- On a local production build, a token minted as Release bot created an issue and a comment, and a plain token by the same person added a second comment. The API returns the label on the first and null on the second, and the issue page shows Release bot with the agent mark next to Bob Reyes without it. Transcript and screenshots are under .factory/artifacts with C007 in the name.
- Next: a blind verifier checks the milestone, then the branch orbit-10-agent-name is pushed.

## 2026-09-04 01:59 - F031
You asked for: A comment made through a token shows the agent's name (ORBIT-10)
- Five real-database tests prove it: a labelled token labels the comment, the issue and the attachment it creates and the API returns the label; an unlabelled token and a browser session store no label; a label passed as input is ignored.
- Next: the CLI transcript and a screenshot on a local run, the full check set, and the push.

## 2026-09-04 01:58 - F030
You asked for: A comment made through a token shows the agent's name (ORBIT-10)
- A comment, an issue or an attachment made through a labelled token now stores the agent's name, the API returns it, and every author renderer shows the name with a small agent mark: issue comments, the reporter field, attachments, page comments and the Bassam issue card.
- Next: real-database tests, then the CLI transcript and a screenshot on a local run.

## 2026-09-04 01:55 - F029
You asked for: A comment made through a token shows the agent's name (ORBIT-10)
- A token can now carry an agent name. The create dialog has an Agent name field, the token list shows it, and every call through the token carries the name.
- Next: comments, issues and attachments store the label, queries return it, and every author renderer shows it with an agent mark.

## 2026-09-04 01:49 - C006
You asked for: ORBIT-9: an agent can read and clear its notifications
- Done. An agent calls notification.list to see its own notifications, unread first and newest first, with a cursor and a limit up to 100. Each row carries the type, the issue key or page, the actor, the text, createdAt and readAt. notification.read marks a set of them read and reports the count. Both work on Bassam, MCP, the HTTP API and the orbit CLI, on two new token scopes.
- A blind verifier found that read rows sorted by the time they were read and that the cursor skipped rows. I fixed it, and a second blind round confirmed the fix with walks at three limits over eleven mixed rows. Typecheck, lint, the action registry check, 370 unit tests, 212 integration tests and the production build are green.
- Branch orbit-9-notifications is pushed with three code commits on main and no harness file.
- Needs you: nothing blocks. Parked: an unknown cursor answers HTTP 500 instead of a 4xx, the actor in the list has no id or email, and creating an issue with an assignee sends no ASSIGNED notification today.

## 2026-09-04 01:45 - B003
You asked for: An agent can read and clear its notifications (ORBIT-9)
- The blind verifier found that read notifications sorted by the time they were read, and that the cursor skipped and repeated rows. Fixed: unread rows come first and read rows follow, both newest first, and a cursor walk at any limit visits each row once. A test proves it.
- Next: a second verification round on a rebuilt local run, then the push.

## 2026-09-04 01:38 - C006
You asked for: An agent can read and clear its notifications (ORBIT-9)
- On a local production build, Bob's token listed his notifications (a comment, a mention and an assignment), walked them with a small limit and a cursor, marked them read, and listed them again as read. The transcript is in .factory/artifacts/C006-orbit9-notifications-transcript.md.
- Next: a blind verifier checks the milestone, then the branch orbit-9-notifications is pushed.

## 2026-09-04 01:37 - F028
You asked for: An agent can read and clear its notifications (ORBIT-9)
- Five real-database tests prove it: a token lists only its own user's notifications with the issue key and actor, unread first and newest first, walks them with a cursor and a small limit, marks only its own ids read with a count, and is refused without the scopes.
- Next: the CLI transcript on a local run, the full check set, and the push.

## 2026-09-04 01:37 - F027
You asked for: An agent can read and clear its notifications (ORBIT-9)
- Agents now have notification.list and notification.read on Bassam, MCP, the HTTP API and the orbit CLI. The list is unread first and newest first, with a cursor and a limit up to 100. Two new token scopes cover them, and the token dialog shows them.
- Next: real-database tests, then the CLI transcript on a local run.

## 2026-09-04 01:32 - C005
You asked for: ORBIT-8: an API token can be scoped to one project
- Done. A token can be pinned to one project. It reads and writes that project's issues, comments, attachments and sprints, and every other thing refuses it with the same denied error on the HTTP API, MCP and the CLI. The settings page dialog has a project picker, and the token list shows the project.
- A blind verifier checked the whole milestone on a local production build and found that all six Ships-when lines hold. Typecheck, lint, the action registry check, 374 unit tests, 212 integration tests and the production build are green.
- Branch orbit-8-project-token is pushed with six code commits and no harness file, in the tree or in the history.
- Needs you: ticket B002 asks whether a project token may read the pages linked to its issues. Today it reaches no page, because a page belongs to a space and not to a project. One small parked finding: a link made by someone else can show a project token the key, title and status of an issue in another project.

## 2026-09-04 01:25 - C005
You asked for: An API token can be scoped to one project (ORBIT-8)
- On a local production build, Bob's token pinned to ENG read, commented and listed inside ENG, and was refused on OPS, on spaces, on pages and on workspace administration. The admin's workspace token reached both projects. The transcript is in .factory/artifacts/C005-orbit8-project-token-transcript.md.
- Next: a blind verifier checks the whole milestone, then the branch orbit-8-project-token is pushed.

## 2026-09-04 01:24 - F025
You asked for: An API token can be scoped to one project (ORBIT-8)
- On the API tokens settings page, the create dialog now has a Project select under Workspace: Whole workspace, or one project of that workspace. The list shows the project next to the workspace. Proven in a headless browser: a token minted with Engineering shows MAIN / ENG.
- Next: the CLI transcript, the full check set on the final tree, and the push.

## 2026-09-04 01:21 - F026
You asked for: An API token can be scoped to one project (ORBIT-8)
- Five real-database tests prove it on the agent surface: a project token reads, comments, updates and creates in its own project, lists only its project, is refused on the other project, on pages and on workspace administration, and a workspace token still reaches both projects.
- Next: the CLI transcript on a local run, the full check set, and the push.

## 2026-09-04 01:19 - F024
You asked for: An API token can be scoped to one project (ORBIT-8)
- A project token now reaches only its project's issues, comments, attachments and sprints. Pages, other projects and workspace administration refuse it with the same denied error as every other refusal, on the HTTP API, MCP and the CLI.
- Next: the settings page picker, the tests, and the CLI transcript.

## 2026-09-04 01:17 - F023
You asked for: An API token can be scoped to one project (ORBIT-8)
- A token can now carry a project. Minting one pins it to that project and its workspace, and every token surface puts the pin on the acting user.
- Next: the guards that refuse a project token outside its project, the settings page picker, tests, and the CLI transcript.

## 2026-09-04 01:12 - C004
You asked for: ORBIT-7: Orbit pushes issue events to a webhook
- Done. A workspace admin registers a webhook with webhook.create, sees it with webhook.list and removes it with webhook.delete, from Bassam, MCP, the HTTP API or the orbit CLI. Every issue create, update, comment and move is POSTed to it as signed JSON through the pg-boss worker, with three retries and backoff, and the last delivery outcome is on the row.
- A blind verifier checked the whole milestone on a local production build and found that all six Ships-when lines hold. Typecheck, lint, the action registry check, 372 unit tests, 215 integration tests and the production build are green.
- Branch orbit-7-webhooks is pushed. Its tip holds only the code. The Stop hook pushed three board commits with it before I caught it, so the branch history still contains .factory files. A force push, which I am not allowed to do, would remove them.
- Needs you: ticket B001 asks which targets a webhook may point at. Today any http or https URL is accepted, including private and link-local addresses. Also: the local dev database was wiped by my mistake and rebuilt from the seed, so your local QA data is gone.

## 2026-09-04 01:04 - C004
You asked for: Orbit pushes issue events to a webhook (ORBIT-7)
- On a local production build with the worker running, the admin registered a webhook from the CLI, created an issue and moved it. The local receiver got two signed POSTs, one per event, and verified both signatures. The transcript is in .factory/artifacts/C004-orbit7-webhook-delivery-transcript.md.
- Next: a blind verifier checks the whole milestone, then the branch orbit-7-webhooks is pushed.

## 2026-09-04 01:03 - F022
You asked for: Orbit pushes issue events to a webhook (ORBIT-7)
- Ten tests prove the signature, the admin-only action set, the fan-out to the right webhooks only, one real delivery to a local http server with a valid signature, and a failing endpoint tried four times and recorded on the row.
- Next: the full check set and the CLI transcript on a local run, then the push of orbit-7-webhooks.

## 2026-09-04 01:01 - F021
You asked for: Orbit pushes issue events to a webhook (ORBIT-7)
- Every issue create, update, comment and move now queues one delivery per subscribed webhook. If the queue is down, the write still succeeds and the failure is logged.
- Next: tests, then the CLI transcript on a local run.

## 2026-09-04 01:01 - F020
You asked for: Orbit pushes issue events to a webhook (ORBIT-7)
- A workspace admin can now create, list and delete webhooks from any surface: Bassam, MCP, the HTTP API and the orbit CLI. A plain member is refused. The secret is shown once, on create.
- Next: tests, then the CLI transcript on a local run.

## 2026-09-04 00:59 - F019
You asked for: Orbit pushes issue events to a webhook (ORBIT-7)
- The database has a webhook table per workspace, and the code can sign a body, queue one delivery per subscribed webhook, and POST it with three retries and backoff. The last delivery outcome is recorded on the row.
- Next: the admin actions to create, list and delete webhooks, and the fan-out from issue create, update, comment and move.

## 2026-09-04 00:57 - F019
You asked for: ORBIT-7 incident: the local dev database was wiped
- I ran prisma migrate diff with the local dev database as the shadow database. Prisma resets a shadow database, so the local orbit database lost all rows: users, workspaces, issues, tokens. No backup existed. The QA data you created locally (the BEYON and QAB workspaces, the QA users, ENG-176 and ENG-177) is gone. Nothing outside this machine was touched.
- I am rebuilding the local database from the migrations and the seed, so the seeded accounts and projects are back. The seeded admin has no 2FA any more.
- Needs you: if you had local data you care about, it cannot come back from here. Tell me if you want any of it recreated by hand.

## 2026-09-04 00:43 - C003
You asked for: ORBIT-6: an agent can notify the workspace admins
- Done. An agent can call issue.notify_admins with an issue key and a message. It posts the message on the issue as a comment that starts with For the admins, and it notifies every admin of the workspace. Plain members and the actor get nothing.
- A blind verifier checked the whole milestone on a local production build and found that every Ships-when line holds. Typecheck, lint, the action registry check, 370 unit tests, 212 integration tests and the production build are all green.
- Branch orbit-6-admins is pushed with four commits, one per ticket. Nothing under .factory and no factory shim is on the remote.
- Needs you: decide what happens when the only admin of a workspace escalates. Today the comment is posted, nobody is notified, and the action still returns ok. The other parked findings are in the M5 milestone file.

## 2026-09-04 00:38 - C003
You asked for: An agent can notify the workspace admins (ORBIT-6)
- A CLI run on a local production build proves it end to end. Bob, a plain member, ran issue.notify_admins on a fresh issue. The comment appeared on the issue with the For the admins prefix, and the one admin of the workspace got the notification. No member got one.
- The transcript is in .factory/artifacts/C003-orbit6-notify-admins-transcript.md.
- Next: a blind verifier checks the whole milestone against the requirement, then the branch orbit-6-admins is pushed.

## 2026-09-04 00:35 - F018
You asked for: An agent can notify the workspace admins (ORBIT-6)
- Five real-database tests prove the comment, the fan-out to two admins, no notification to a plain member, an empty message refused, and an outsider denied.
- The issues integration suite passes with 25 tests.
- Next: a CLI transcript on a local run, then the full check set and a push of the branch.

## 2026-09-04 00:35 - F017
You asked for: An agent can notify the workspace admins (ORBIT-6)
- Agents can call issue.notify_admins with an issue key and a message. Bassam, the MCP tools, the HTTP API and the orbit CLI all have it, from one definition.
- The action registry check passes with the new action registered and scoped to issues:write.
- Next: real-database tests and a CLI transcript on a local run.

## 2026-09-04 00:35 - F016
You asked for: An agent can notify the workspace admins (ORBIT-6)
- The server now has a notify-admins action. It posts the message on the issue as a comment that starts with For the admins, and it sends a notification to every admin of the workspace.
- The actor is never notified, and a plain member is never notified.
- Next: the action is exposed to agents, tested against a real database, and proven from the CLI on a local run.

## 2026-09-03 23:50 - F009
You asked for: imagine
- done
- n/a

## 2026-09-03 23:50 - F008
You asked for: imagine
- done
- n/a

## 2026-09-03 23:50 - F007
You asked for: imagine
- done
- n/a

## 2026-09-03 23:50 - F006
You asked for: imagine
- done
- n/a

## 2026-09-03 23:50 - F009
You asked for: imagine
- done
- n/a

## 2026-09-03 23:50 - F008
You asked for: imagine
- done
- n/a

## 2026-09-03 23:50 - F007
You asked for: imagine
- done
- n/a

## 2026-09-03 23:50 - F006
You asked for: imagine
- done
- n/a

## 2026-09-03 23:50 - F005
You asked for: add question/answeredAt to Comment model
- kind + answeredAt fields, enum, migration
- next
