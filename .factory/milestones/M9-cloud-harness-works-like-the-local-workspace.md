---
id: M9
title: Cloud Harness works like the local workspace
requires: []
---

## Goal

The cloud Harness provides the local work flow, an upgraded runner, a separate yas login profile, and a proved release path.

## Ships when

- [x] The existing runner has 8 vCPUs and 32 GiB RAM, and its projects and services survive the upgrade.
- [x] Direct cloud sessions use interactive rules, while optional Orbit work keeps its own unattended route.
- [x] Cloud and local use the same harness structure and current app source, with project work preserved.
- [x] yas uses a separate Claude profile and does not change ccp or ccw.
- [x] Equivalent real agent tasks pass locally and in cloud, with board, checks, commits, and output evidence.
- [x] The prepared Orbit title release reaches production and passes live checks through the approved release path.
- [x] Independent verification records the result and any remaining limits.

## Notes

The user approved implementation and deployment in chat. No second plan approval is required. The yas account sign-in remains the user's own action. Existing session work must be recorded before the required VM restart.

## Parked findings

- The CLI test suite inherits CODEX_SESSION_ID and then fails session-isolation cases. Unset agent session variables for this suite. This predates the M9 template changes.
- The scaffold package.json factory script points at bin/factory.mjs. The supported ./factory launcher works; the real proof tasks used it. Correcting this unused script is separate work.
- At a small viewport, an update success toast can briefly cover the modal title. The action buttons remain visible.
- The automation and interactive checkout files are separate. Existing development environment files remain linked, so this does not isolate their databases.
- The full local UI command stops at 9/20 dock checks because the development Electron process does not attach to its temporary Herdr session on this Mac. The signed packaged app passes its 14 terminal and bundle checks, and the changed update flow passes 40/40.
- The web check passes 78/79. It saves a pasted image but its terminal path assertion does not see the typed path within three seconds. The live paste fix was proved under B024; this test issue is outside M9.
- The installed app passes strict code-signature verification. It is not notarized, so Gatekeeper assessment rejects it. The existing local install still opens normally.

Proof rounds: 1

## Evidence

- 2026-09-09 .factory/artifacts/verify-M9.md - Independent verification passed every required ticket
