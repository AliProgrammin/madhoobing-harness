---
id: C001
title: the docs and the audit page name every host
milestone: M1
blocked-by: [F002, F004, F005]
waiting-on:
---

## Goal

Somebody who has never seen this harness can install it on the host they already use, and audit
what it does there.

## Done when

- [ ] The README install section names the three hosts that run the harness today - Claude Code,
      Codex, OpenCode - and what each needs, including Codex hook trust. Cursor CLI is named as
      planned (F003), not as supported.
- [ ] `architecture.html` section 6 becomes a per-host wiring table, and the diagram no longer
      implies Claude Code is the only host.
- [ ] `architecture.svg` is regenerated from the updated diagram, so the README picture matches.
- [ ] The audit page's deviation table says what changes per host - which host can steer a stopped
      agent, which caps the loop, and where enforcement is weaker.
- [ ] `.factory/memory.md` records three decisions: the engine and adapter split and why, the
      `.factory` name collision with Factory AI's droid CLI accepted rather than migrated, and
      Codex's silent hook-trust behavior.
- [ ] The prose goes through the `unslop` pass, because it is copy an audience reads.

## Notes

Blocked by the four build tickets on purpose: documentation written before the work is a guess, and
this milestone is specifically about claims matching reality.

The honest ranking to publish, from the 2026-09-01 research: Codex and Cursor CLI can steer a
stopped agent and cap the loop; OpenCode can steer but caps nothing; Goose can force a continuation
but cannot say why; Cline, Crush, Aider, Zed and Continue cannot do it at all. Naming what does not
work is as useful as naming what does.
