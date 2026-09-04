---
id: B002
title: ORBIT-8: decide whether a project token may read pages linked to its issues
milestone: M7
blocked-by: []
waiting-on: A project token cannot reach any page today, because a page belongs to a space and not to a project. Do you want a project token to read the pages linked to its project's issues? Today the answer is no.
owner: agent
---

## Goal

A product decision on pages for a project-pinned token, then the change if the answer is yes.

## Done when

- [ ] The decision is recorded in `.factory/memory.md`: keep pages out of reach (today), or let a project token read the pages linked to its project's issues through IssueDocLink.
- [ ] If yes: `assertPageAccess` in `lib/authz.ts` accepts a page linked to an issue of the pinned project, with a test in `lib/actions/project-token.integration.test.ts`.

## Notes

The Orbit ticket says a project token may act on "pages that belong to that project". A page belongs to a space, not to a project, so the build refused every page and space to a project token. The blind verification (.factory/artifacts/verify-M7.md) called that a reasonable reading and noted the side effect: a project token with pages:read cannot read a page linked to one of its issues.
