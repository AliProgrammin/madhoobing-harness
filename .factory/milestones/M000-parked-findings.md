---
id: M000
title: parked findings
---

## Goal

Findings that are real but did not break the ticket they were found under. They wait here for the
user to promote, so they are neither lost nor allowed to grow the board on their own.

## Parked findings

- 2026-09-01, from B002's blind verification: **a crash mid-init leaves a half-written repository
  and reports nothing.** With a regular file where `.claude/skills/unslop/` should be a folder,
  init exits 4 with an `ENOTDIR`, having already written `AGENTS.md`, `.claude/settings.json`,
  `.claude/hooks/` and part of `.claude/skills/`, but no `.factory/`, no `./factory` and no
  `CLAUDE.md`. Nothing pre-existing was destroyed - the verifier checked with md5 - so this is an
  unreported outcome rather than a deletion. The odd precondition is why it is parked. The partial
  state also shows `review-gates` installed without being asked for, which suggests init copies the
  whole catalogue and prunes after.

- 2026-09-01, from B002's blind verification: **an empty `.claude/skills/<name>/` folder turns an
  optional skill on.** Init writes the harness SKILL.md into it and reports the write, so the
  report is honest. The question is whether an empty folder should count as consent.
