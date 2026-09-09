---
id: C017
title: Upgrade the cloud runner and restore its workspaces
milestone: M9
blocked-by: []
waiting-on:
owner: agent
session: 01a0868f-7c2d-7d13-8aea-19cdb9ff1acf
---

## Goal

The existing cloud runner has more capacity and returns with its project work and services intact.

## Done when

- [x] The same EC2 instance runs with 8 vCPUs and 32 GiB RAM.
- [x] A pre-restart record preserves project revisions, uncommitted work, terminal session identities, and service settings without credentials.
- [x] The Harness HTTPS page, SSM access, project previews, and required services work after restart.
- [x] The report states which sessions resumed and which need a fresh agent turn.

## Notes

The user approved this work in chat on 2026-09-09. Preserve existing project work and accounts. Record only non-secret evidence.

## Checks

- 2026-09-09 green: AWS EC2 status checks - passed, factory-sessions twice - exit 0 with unchanged pane IDs, required cloud services and previews - active and HTTP 200

## Evidence

- 2026-09-09 .factory/artifacts/C017-cloud-runner-proof.md - The VM, restart, session, service, and preview proof
- 2026-09-09 .factory/artifacts/M9/C017-after-start.json
- 2026-09-09 .factory/artifacts/M9/C017-before.json
- 2026-09-09 .factory/artifacts/M9/C017-checkpoint.json
- 2026-09-09 .factory/artifacts/M9/C017-final-proof.sh
- 2026-09-09 .factory/artifacts/M9/C017-restore-inspect.json
- 2026-09-09 .factory/artifacts/M9/C017-runtime-installed.json

## Commits

- 36c547d C017 restore cloud workspaces after restart
- 77a42d9 C017 mark the startup helper executable
