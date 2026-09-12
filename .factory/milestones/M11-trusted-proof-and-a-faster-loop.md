---
id: M11
title: Trusted proof and a faster loop
requires: [C024, C025, C026]
---

## Goal

The harness proves a repository-wide check with a receipt the CLI produced by running the checks, the installed Harness app runs the current source with fresh terminal sessions, and each agent turn and each ticket costs less time and fewer tokens without weaker proof.

## Ships when

- [x] `./factory verify run` executes the named checks, writes a repository receipt with real exit codes, and the push reminder anchors on it.
- [x] This repository carries a committed passing receipt, and the push reminder names only the changes after it.
- [x] The installed Harness app is rebuilt from the current source, the old app is closed, and the projects open in fresh hashed herdr sessions.
- [ ] The approved speed tickets ship with a measured before and after for tokens per turn and test wall time.
- [ ] Independent verification at the milestone end confirms these outcomes.

## Evidence

## Parked findings

- The packaged check leaves its probe herdr session running after it passes. Its cleanup looks for the old session name; the hashed name from B028 escapes it. Seen on 2026-09-12 as h-packaged-pro-1dbdfc417b407c5b63c235e6.
