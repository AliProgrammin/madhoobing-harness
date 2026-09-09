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
- [ ] The Harness HTTPS page, SSM access, project previews, and required services work after restart.
- [x] The report states which sessions resumed and which need a fresh agent turn.

## Notes

The user approved this work in chat on 2026-09-09. Preserve existing project work and accounts. Record only non-secret evidence.
