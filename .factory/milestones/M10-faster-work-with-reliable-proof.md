---
id: M10
title: Faster work with reliable proof
requires: [B027, B028, B029, C023]
---

## Goal

The harness removes repeated work and keeps review, proof, and runtime state reliable.

## Ships when

- [x] Review hints follow the risk policy, and targeted checks cannot hide changes from boundary verification.
- [x] Project sessions remain distinct, and web requests recover or fail within a fixed time.
- [x] Board and attention share current state without overlapping background polls.
- [x] Approved work skips repeated planning, and checks can use the same verified build.
- [x] Tests and independent boundary verification confirm these outcomes.

Proof rounds: 1

## Parked findings

The existing web bundle exceeds the 500 kB warning threshold. No new requirement-breaking defect remains.

## Evidence

- 2026-09-12 .factory/artifacts/verify-M10.md - Independent boundary verification: 48 checks passed
- 2026-09-12 .factory/artifacts/M10-checks.md - Full test suites, builds, browser journeys and limits
