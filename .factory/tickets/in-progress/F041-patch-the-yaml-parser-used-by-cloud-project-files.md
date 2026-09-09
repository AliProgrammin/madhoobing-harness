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
- [ ] The cloud runtime receives the same patched lockfile and passes checks.

## Notes

The final release audit found js-yaml 3.15.1 under gray-matter. The app uses this parser for project tickets and memory. GHSA-2883-xcg3-v3hh fixes this denial of service in 3.15.2. This runtime security finding is within the approved cloud release checks. Update only this dependency family; do not apply unrelated audit fixes.
