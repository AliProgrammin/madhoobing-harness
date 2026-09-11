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
