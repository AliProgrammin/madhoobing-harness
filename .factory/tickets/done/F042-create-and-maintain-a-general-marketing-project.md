---
id: F042
title: Create and maintain a general marketing project
milestone: 
blocked-by: []
waiting-on:
owner: agent
session: 01a0872b-bf21-7ba2-bcbf-43b49f002cd5
---

## Goal

Create a company-neutral marketing harness that guides setup through grilling and supports the full marketing function. Reuse the existing board, memory, runtime adapters, and upstream skills.

## Done when

- [x] CLI create and init select the marketing template. Market in the app uses the same path.
- [x] A fresh marketing project has setup guidance, general marketing coverage, licensed reused skills, and no company data or required Lavish workflow.
- [x] Tool guidance covers Firecrawl and Higgsfield setup without requiring credentials to create a project or granting external spending or publishing scope.
- [x] Marketing updates and skill switches retain the selected template and preserve company context and project-owned files.
- [x] CLI lifecycle tests and relevant app checks pass. An independent review checks a fresh project against these requirements.
- [x] The packaged harness includes the marketing template. The basic template still works.
- [x] After verification, create a general marketing project at /Users/alihussain/Desktop/marketing without company data.

## Notes

Approved in chat. Decisions D095 and D096 define scope. Build the reusable folder with no company data. Reuse batelco2 only for general production guidance. The user also requested a marketing project on the Desktop after implementation. No deployment, account setup, paid generation, or app reinstall is requested.

## Checks

- 2026-09-09 green: Root npm test: 435 passed; final marketing lifecycle tests: 5 passed, UI typecheck, build, embed: exit 0; UI tests: 89 passed, UI create-check: 34 passed; skills-check: 23 passed; update-check: 40 passed, Desktop project creation, neutral context and runtime file checks: exit 0, git diff --cached --check: exit 0

## Commits

- 75d45ea F042 Add the general marketing template

## Evidence

- 2026-09-09 .factory/artifacts/F042-checks.md
- 2026-09-09 .factory/artifacts/verify-F042.md
