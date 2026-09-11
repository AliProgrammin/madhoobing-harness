---
id: B026
title: Keep removed cloud projects out of the list
milestone:
blocked-by: []
waiting-on:
owner: agent
session: 01a0872b-bf21-7ba2-bcbf-43b49f002cd5
---

## Goal

Keep only orbit visible in the cloud Harness without deleting files or stopping agent sessions.

## Done when

- [x] Removed projects stay absent after repeated folder scans. Explicit add restores a project.
- [x] The cloud list contains only /home/ubuntu/projects/orbit after refresh.
- [x] All seven project folders remain intact. Agent services and Orbit stay running.
- [x] The change passes tests and review. The prior registry and preferences have recoverable backups.

## Notes

Authorized cloud list cleanup. Remove factory-todo, harness-proof-cloud, madhoobdev, madhoobing-harness, orbit-C016, and todolist from the list only. Deploy only the registry repair to the cloud Harness service. Do not deploy Orbit or reinstall the local app.

## Checks

- 2026-09-11 green: UI typecheck: exit 0; UI tests: 90 passed, Local and cloud server builds: exit 0, Three live cloud scans: orbit only, All project folders remain; agent service PIDs unchanged; cloud HTTP 302

## Commits

- c0b906a B026 Keep removed projects hidden during folder scans

## Evidence

- 2026-09-11 .factory/artifacts/B026-checks.md
- 2026-09-11 .factory/artifacts/verify-B026.md
