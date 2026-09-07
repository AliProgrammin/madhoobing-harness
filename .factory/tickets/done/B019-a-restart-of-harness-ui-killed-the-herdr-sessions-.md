---
id: B019
title: A restart of harness-ui killed the herdr sessions the web app started
milestone: M8
blocked-by: []
waiting-on:
owner: agent
session: 7cf26407-fe68-4be0-aef0-d66fa79a6cd5
---

## Goal

A restart of the web service on the runner leaves every herdr session, and the agent in it, running.

## Done when

- [ ] harness-ui.service runs with KillMode=process, shown by systemctl show, so a stop of the service ends the node process alone.
- [ ] The three sessions the restarts of 2026-09-07 killed (orbit, madhoobdev, todolist) run again with their Claude conversations resumed by id.
- [ ] The README names the setting and the reason.

## Notes

Found by the M8 blind verifier. The service had no KillMode line, so systemd's default control-group took the herdr servers the app spawned with it. Three restarts today (15:12, 16:02 and 16:23 UTC) ended the orbit, madhoobdev and todolist sessions and the Claude agents in them; the factory-todo session runs as its own unit and survived. The unit now carries KillMode=process, and each killed session was started again outside the service's cgroup with claude --resume on its transcript id.

## Checks

- 2026-09-07 green: runner: systemctl show harness-ui -p KillMode - KillMode=process, runner: herdr status server for orbit, madhoobdev, todolist - running, each pane on claude --resume of its transcript

## Evidence

- 2026-09-07 .factory/artifacts/verify-M8.md - the blind verifier's finding with the herdr log and journal times

## Commits

- f2b472f B019: harness-ui keeps the herdr sessions across a restart
