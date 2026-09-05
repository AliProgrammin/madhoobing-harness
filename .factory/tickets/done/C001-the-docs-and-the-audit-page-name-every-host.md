---
id: C001
title: the docs and the audit page name every host
milestone: M1
blocked-by: [F002, F004, F005]
waiting-on:
session: 7cf26407-fe68-4be0-aef0-d66fa79a6cd5
---

## Goal

Somebody who has never seen this harness can install it on the host they already use, and audit
what it does there.

## Done when

- [x] The README install section names the three hosts that run the harness today - Claude Code,
      Codex, OpenCode - and what each needs, including Codex hook trust. Cursor CLI is named as
      planned (F003), not as supported.
- [x] `architecture.html` section 6 becomes a per-host wiring table, and the diagram no longer
      implies Claude Code is the only host.
- [x] `architecture.svg` is regenerated from the updated diagram, so the README picture matches.
- [x] The audit page's deviation table says what changes per host - which host can steer a stopped
      agent, which caps the loop, and where enforcement is weaker.
- [x] `.factory/memory.md` records three decisions: the engine and adapter split and why, the
      `.factory` name collision with Factory AI's droid CLI accepted rather than migrated, and
      Codex's silent hook-trust behavior.
- [x] The prose goes through the `unslop` pass, because it is copy an audience reads.

## Notes

Blocked by the four build tickets on purpose: documentation written before the work is a guess, and
this milestone is specifically about claims matching reality.

The honest ranking to publish, from the 2026-09-01 research: Codex and Cursor CLI can steer a
stopped agent and cap the loop; OpenCode can steer but caps nothing; Goose can force a continuation
but cannot say why; Cline, Crush, Aider, Zed and Continue cannot do it at all. Naming what does not
work is as useful as naming what does.

## Commits

- 1db76db The harness runs its own board, and M1 is filed
- 3bfc718 board: the work-loop repair goal - C005 filed, B001 and F001 criteria updated, C001 and B011 re-ordered
- 33f725a C001: the docs and the audit page name every host

## Checks

- 2026-09-05 green: python3 -c "import xml.dom.minidom; xml.dom.minidom.parse('architecture.svg')", node .claude/skills/simple-english/lint.mjs README.md
