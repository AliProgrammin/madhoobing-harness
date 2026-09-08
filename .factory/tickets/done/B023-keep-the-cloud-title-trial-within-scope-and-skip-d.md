---
id: B023
title: Keep the cloud title trial within scope and skip database writes
milestone:
blocked-by: []
waiting-on:
owner: agent
session: 01a08058-9520-7f61-a7c4-471f7806ae59
---

## Goal

The Orbit trial changes only the product title and cannot run migrations or seed code on production.

## Done when

- [x] The final source diff changes only title metadata and the shared logo wordmark, plus its checks and work records.
- [x] The release uses the existing app service, preserves its configuration, and starts without migrations or seed code.
- [x] The final candidate checks pass before release.

## Notes

Required by C016. Independent review: .factory/artifacts/verify-C016-predeploy.md.
Remove only the cloud agent's extra changes. Preserve all earlier work.
The cloud checkout is older than production. The trial must use a separate worktree at deployed commit 5fb9ac7.
The runner can push Orbit images and update Orbit services, but cannot register app task definitions. If needed, grant only registration for the Orbit app task family and PassRole for its two existing ECS roles. Do not grant other project deployment access.
Production is ARM64; the runner is x86. Keep the production task platform unchanged. Reuse the exact production ARM64 runtime and dependencies with the new platform-independent Next build and the two changed source files. Reject architecture-specific build output. Test the assembled ARM64 image under QEMU before release. Installing ARM emulation on the runner is a required build-tool step; no new instance is needed.

## Checks

- 2026-09-08 green: npm run typecheck: exit 0 on cloud candidate, npx eslint app/layout.tsx components/brand/orbit-logo.tsx: exit 0, npm test: exit 0, 83 files and 1266 tests, Docker ARM64 smoke: /login HTTP 200 and Orbit2; native dependencies preserved, Task definition comparison: only image and startup command differ from production baseline

## Evidence

- 2026-09-08 .factory/artifacts/C016-deployment-trial.md - Corrected two-file candidate, checks, image architecture, and safe startup proof
- 2026-09-08 .factory/artifacts/verify-C016-production.md - Independent live check confirms two-file title release and unchanged service settings

## Commits

- 6f8794e B023: limit cloud title release and preserve production runtime
