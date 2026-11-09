---
id: M12
title: Agents keep going, safely
requires: []
---

## Goal

Agents keep building while the user is away, ask only true blockers at the end, show their status, use less of the laptop, and cannot lose data or be driven by a project file. Plan: `.factory/plans/M12-agents-keep-going.html`. Sources: `.factory/artifacts/harness-audit-2026-09-28.md` and `.factory/artifacts/pain-points-2026-10-01.md`. Decisions: D107, D108, D109, D110.

## Ships when

- [x] An agent stops only when nothing in the active milestones can be built, proved by stop-hook tests.
- [x] A reversible choice gets a default and no wait, stated in the agreement and the hook text.
- [x] `./factory status` shows what runs, what is left and what needs the user.
- [x] The CLI loses no memory or progress text under parallel writes, proved by tests.
- [x] A project HTML file cannot reach the web app's terminals, proved by a test.
- [x] The full suite passes and a blind verification of the milestone passes.
- 2026-11-09 Closed in the hygiene review: all tickets done or cancelled.

## Parked findings

Deferred by D110. Details in `.factory/artifacts/harness-audit-2026-09-28.md`.

- Orbit user allowlist for the bridge (S3 full fix). Before Orbit serves other people.
- Stricter cloud-guard (M4). With the allowlist.
- Preview proxy on a separate origin (S8). Orbit browser debug port (S10). Bridge reliability (S4-S7, S12, S15-S18).
- Marketing template cleanup (R1, R15). Memory ids after D999 (C13). Order of `next` (C12). `ticket renumber` (C11). Remaining low items (L1, L2, C14, C15, S14, S19, S20, R16-R23).
- Harness files removed from `madhoobing-harness-ui/` on 2026-09-29, not by this session. Waits on the user before any restore.
- B033 trade-off: an HTML page opened at its `/files` url in the web app can no longer load relative images, CSS or JS next to it (sandboxed page sends no cookie, server answers 401). Self-contained pages render the same. A fix needs signed file urls, a security design choice.
- B033 scope: the desktop `harness-file` protocol and the desktop `projects:create` are unchanged. The bridge does not strip 8-bit controls (0x80-0x9f).
- verify-B033-B034 finding 1 (high): `/preview/<port>/` pages run on the app's origin and can open `/ws`. This is audit S8, deferred by D110. Fix before the web app serves dev servers you do not trust.
- verify-B033-B034 finding 7: creating a project from the web app starts a session in the user's real herdr.

Proof rounds: B033 and B034 - 1 (fixes in B036, B037). B032 - 1 (fixes in B038-B040).
- `update` still rewrites an edited shim, and `mergeSettings` during `update` still replaces a whole harness matcher group, so a user hook inside one is lost on update.
- verify-B032 F2: text a user writes inside `## Index` of memory.md is dropped. Help calls the Index generated.
- F047: the OpenCode plugin does not show the one-line status.
- verify-M12 5-A: Ships-when line 5 holds for `/files` only. `/preview/<port>/` still serves a dev server page on the app's origin with `/ws` access. Deferred as audit S8 by D110: a sandbox there breaks dev servers that need cookies.
- verify-M12 3-A: after the third stop on one background job, later stops show no status line. 3-B: `status` does not show recorded agents, a pause, or in-review tickets of a live session. 7-B: `verify run` runs at nice 0. `uninstall` without `--force` refuses with exit 0.

Proof rounds: M12 - 1 (fixes in B042-B046).

## Evidence

- 2026-10-01 .factory/artifacts/verify-M12.md - blind verification of the milestone, round 1 findings fixed in B042-B046
- 2026-10-01 .factory/artifacts/verify-M12.json - full checks pass at 0762338
