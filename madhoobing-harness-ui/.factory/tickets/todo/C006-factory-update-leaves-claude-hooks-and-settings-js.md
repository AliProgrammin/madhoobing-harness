---
id: C006
title: factory update leaves .claude/hooks and settings.json behind
milestone: 
blocked-by: []
---

## Goal

`factory update` carries the Stop hook and hook settings the way it carries skills, so a
hook fix reaches projects that already exist.

The keep-going hook gained its session-intent gate, the background-task check and the
pause file on 2026-08-15, and every live project needed a hand copy. Hooks are template
artifacts like skills; update must own them.

## Done when

- [ ] update rewrites .claude/hooks/* when they differ from the templates
- [ ] a hook file the project wrote itself is left alone (same ownership rule as skills)
- [ ] settings.json is merged, never overwritten - a user's own hooks survive (GSD lost
      user settings exactly this way, their issue 3856)
- [ ] already-current projects still write nothing (mtime test extends to hooks)
- [ ] tests cover a drifted hook, a user hook, and the merge
