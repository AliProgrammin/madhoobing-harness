---
id: F016
title: the bridge: an Orbit ticket becomes a session, a question becomes a comment
milestone: M4
blocked-by: []
waiting-on:
owner: agent
---

## Goal

A small service on the machine carries tickets in and answers out: it types a new Orbit ticket
into the project's tmux session, reads the harness outbox, and posts each line where it belongs.

## Done when

- [ ] The bridge polls Orbit's `issue.list` with `updatedSince` every minute per configured
      project, and for a new issue in a project's workspace it types the issue as a prompt into
      that project's tmux session, and stores the Orbit key on the harness ticket it created.
- [ ] It tails `.factory/state/outbox.jsonl` of each project: a `question` to the requester
      becomes a comment on the Orbit issue and the status waiting-on-requester; a `question` to
      the admin becomes an admin notification and waiting-on-admin; a `report` becomes a comment
      with the bullets; a `status` of in-review uploads the ticket's evidence files and sets the
      Orbit issue to review; a `refused` line becomes an admin notification.
- [ ] A new comment on an issue that is waiting is typed into the session as the answer, and the
      status returns to in progress.
- [ ] One audit line per session is appended to the Orbit issue as a comment: cost, duration,
      model, evidence count, taken from the harness report and the session log.
- [ ] A session that ends with no report and no question for ten minutes gets an admin
      notification with the log's last lines.
- [ ] Runs as a systemd unit on the machine, configured by one file that lists projects: Orbit
      workspace, project, tmux session, checkout path. Tests cover the mapping of each outbox
      kind to its Orbit call with a fake Orbit.

## Notes

Depends on F015 for the outbox, C002 for the machine and sessions, C003 for `updatedSince` and
the comments cursor. Orbit's statuses waiting-on-requester and waiting-on-admin and the admin
inbox are part of F017; until they land, the bridge uses a label for the waiting state and a
comment that mentions the admin. Typing into tmux: `tmux send-keys -t <session> "<text>" Enter`,
the same trick the Harness app's terminal uses.

## Commits

- 2975dc5 board: F016 the bridge in progress; night plan in memory
- cbe845f F016: the factory bridge carries Orbit tickets in and harness answers out
- 12c08c6 F016: OpenCode's status bar counts as an idle prompt
- 0ddd8c6 F016: the bridge runs on the Mac for the todo proof
- 4562d2c board: F016 in review

## Checks

- 2026-09-03 green: node --test factory-bridge (12 pass); npm test (274 pass); one real cycle: TODO-1 picked up, comment posted on Orbit, brief typed into the session
- 2026-09-03 green: end to end on this Mac: TODO-1 filed in Orbit, picked up in 2 s, brief typed into an OpenCode session on a free model, 4 harness tickets written and moved to done, 8 outbox lines delivered to Orbit as comments, branch todo-1-plain pushed, 9 tests green, the app clicked through by Playwright with screenshots

## Evidence

- 2026-09-03 .factory/artifacts/verify-TODO-1-added.png - the todo app on 3300, clicked through by the orchestrator: added.png (local only)
- 2026-09-03 .factory/artifacts/verify-TODO-1-ticked.png - the todo app on 3300, clicked through by the orchestrator: ticked.png (local only)
- 2026-09-03 .factory/artifacts/verify-TODO-1-deleted.png - the todo app on 3300, clicked through by the orchestrator: deleted.png (local only)
