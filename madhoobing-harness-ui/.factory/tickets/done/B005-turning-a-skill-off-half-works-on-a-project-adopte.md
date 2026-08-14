---
id: B005
title: Turning a skill off half-works on a project adopted before the markers
type: bug
---

# Turning a skill off half-works on a project adopted before the markers

A project adopted before the `<!-- factory:skills -->` region existed has a hand-written
`## Secrets` section and `## Skills` list in its AGENTS.md. `writeRegion` finds no markers,
so it appends a fresh region instead of replacing that text.

Proven on a copy of Agentic-lab's AGENTS.md: after `skills disable secrets` the folder is
gone and the agreement still names `secrets` twice. The agent reads the words, reaches for a
skill that is not installed, and improvises - the exact failure the stale-install check was
built to catch. It ends up with two Skills sections as well.

## What it needs

A migration, run by `skills enable|disable` when it finds no markers: recognise the harness's
own `## Secrets` and `## Skills` sections, replace them in place with the marked region, and
leave every other section alone. A project whose AGENTS.md is entirely their own - the
brownfield shape, where the agreement lives in `.factory/working-agreement.md` - must not be
touched at all.

## Done when

- `skills disable secrets` on a pre-marker project leaves no mention of secrets in the
  agreement, and exactly one Skills section
- The user's own sections and wording survive unchanged
- A test builds a pre-marker agreement, toggles a skill, and asserts both
- Agentic-lab specifically comes out clean
