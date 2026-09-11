---
id: C021
title: Add a cloud-only Orbit deployment skill
milestone:
blocked-by: []
waiting-on:
owner: agent
session: 01a0872b-bf21-7ba2-bcbf-43b49f002cd5
---

## Goal

Give cloud Orbit sessions a deployment skill that uses the installed orbit-release command, without installing it locally.

## Done when

- [x] Cloud Orbit has a discoverable skill with the exact release command, live baseline lookup, and rollout checks.
- [x] The skill explains the required Project=orbit tag and does not replace the helper with raw write commands.
- [x] Cloud-only files stay out of Git and the local skill catalogs.
- [x] Read-only checks and pressure scenarios pass. No deployment, IAM change, or project removal occurs.

## Notes

User approved the cloud-only skill. Scope is the existing Orbit checkout on factory-runner. Preserve existing files and sessions. A skill guides behavior but does not enforce runtime access.

## Checks

- 2026-09-11 green: Release helper tests: exit 0, 16 passed, Cloud Git ignore and clean checkout checks: exit 0, Fresh cloud ccw discovery check with tools disabled: exit 0, Local active skill absence check: exit 0, Final skill wording lint: exit 0

## Commits

- 3b8f9d9 C021 Record cloud-only Orbit deployment skill

## Evidence

- 2026-09-11 .factory/artifacts/C021-checks.md
- 2026-09-11 .factory/artifacts/C021-cloud-skill.md
- 2026-09-11 .factory/artifacts/verify-C021.md
