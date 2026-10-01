---
id: B036
title: Web app refuses every project name with a slash and strips forms from markdown
milestone: M12
blocked-by: []
waiting-on:
owner: agent
session: 5392c8a7-4280-4d15-8b8e-6ca2e9982089
---

## Goal

The web app refuses every project name that is not one folder name, and evidence markdown cannot carry a form.

## Done when

- [ ] `projects:create` refuses `x/../y`, `a\\b` and `.`, proved by `test/web-files.test.ts`.
- [ ] A `<form>` in evidence or file-preview markdown is removed, proved by `test/project-markdown.test.tsx`.

## Notes

From the blind verification of B033 (`.factory/artifacts/verify-B033-B034.md`), round 1.

## Commits

- 768d70f B036 B037 Refuse any project name with a slash, strip forms, post only the rule of a refused command

## Checks

- 2026-10-01 green: npx vitest run (madhoobing-harness-ui), node --test factory-bridge/test/*.test.mjs
