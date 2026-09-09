---
id: F041
title: Patch the YAML parser used by cloud project files
milestone: M9
blocked-by: []
waiting-on:
owner: agent
session: 01a0868f-7c2d-7d13-8aea-19cdb9ff1acf
---

## Goal

Project files cannot use the known empty YAML merge flaw to consume excessive CPU in the cloud Harness parser.

## Done when

- [x] The runtime YAML parser uses the patched release and rejects the advisory sample within its merge limit.
- [x] Normal board parsing tests and the build pass.
- [x] The production dependency audit reports no known vulnerabilities.
- [x] The cloud runtime receives the same patched lockfile and passes checks.

## Notes

The final release audit found js-yaml 3.15.1 under gray-matter. The app uses this parser for project tickets and memory. GHSA-2883-xcg3-v3hh fixes this denial of service in 3.15.2. This runtime security finding is within the approved cloud release checks. Update only this dependency family; do not apply unrelated audit fixes.

## Checks

- 2026-09-09 green: npm ci, npm run typecheck, npm test - exit 0, 87/87, npm audit --omit=dev --json - exit 0, zero findings, cloud npm ci, typecheck, tests, build, audit - exit 0

## Evidence

- 2026-09-09 .factory/artifacts/F041-yaml-parser.md - The patched parser, rejection, audit, and cloud proof
- 2026-09-09 .factory/artifacts/M9/F041-deploy-cloud.sh

## Commits

- fec8da1 F041 patch the YAML parser
- 0c1f056 F041 record the cloud parser proof
