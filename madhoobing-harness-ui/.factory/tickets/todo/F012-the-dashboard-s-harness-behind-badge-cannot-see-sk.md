---
id: F012
title: The dashboard's harness-behind badge cannot see skill-only drift
milestone: 
blocked-by: []
---

## Goal

The lane's "harness behind" badge appears whenever pressing Update would change anything,
including a skills-only refresh, so the prompt to update is never missing when the action
would do something.

Today `behind()` in `src/main/factory.ts` byte-compares only the vendored CLI against the
embedded one. F011 made `factory update` refresh installed harness skills too, so a
template skill edit that leaves the CLI identical produces a project the button would fix
but the badge never flags.

## The shape

Do not duplicate the ownership rule ("what counts as a harness skill") in TypeScript, and
do not spawn a node process per project on every dashboard load. Add `factory update
--check` to the CLI: read-only, returns `{ current: true|false }` plus what is stale (cli,
skills by name), exit 0 either way. The app's `behind()` shells that once per project on
`load()` the way `projects:behind` already iterates the registry, and the badge reflects
the answer. The CLI stays the single source of truth.

## Done when

- [ ] `factory update --check` reports current/stale without writing anything (mtimes hold)
- [ ] It names stale skills and a stale CLI separately in JSON
- [ ] The lane badge appears for a project with a skill-only drift and disappears after Update
- [ ] CLI tests cover --check on current, cli-stale, and skill-stale projects
- [ ] The dashboard load does not get measurably slower with several projects (one shell per project stays acceptable; note the timing)

## Notes

Found during F011: its agent left `behind()` alone deliberately rather than fork the
ownership rule into a second language. Pressing Update already does the right thing; this
ticket is only about the prompt to press it.
