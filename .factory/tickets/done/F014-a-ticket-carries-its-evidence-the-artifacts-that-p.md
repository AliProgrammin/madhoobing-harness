---
id: F014
title: a ticket carries its evidence: the artifacts that prove it
milestone:
blocked-by: []
waiting-on:
owner: agent
---

## Goal

A ticket names the files that prove it - verify reports, screenshots, videos, logs - so a person
reading the ticket can open the proof, and the app can show it.

## Done when

- [ ] A ticket and a milestone file can carry a `## Evidence` section: one line per file,
      `- <YYYY-MM-DD> <path> - <what it shows>`, with ` (local only)` appended when git ignores
      the path. The CLI writes the section the way it writes `## Checks` and `## Commits`.
- [ ] `./factory ticket evidence <id> <path> ["<what it shows>"]` adds a line. It refuses a path
      that does not exist, and it never adds the same path twice. The same works for a milestone:
      `./factory milestone evidence <id> <path> ["<what>"]`.
- [ ] On `ticket move <id> in-review` and `ticket move <id> done`, the CLI scans
      `.factory/artifacts/` (recursively) for files whose basename contains the ticket id as a
      whole token (`verify-F061.md`, `F061-rail.png`, `f061-markdown-parity.png`, not `F0611`)
      and adds any not yet listed, with the note left empty. The move's text output names what it
      linked.
- [ ] `ticket show --json` and `milestone show --json` return `evidence: [{ date, path, note,
      local }]`. `ticket show` text prints the section as it is in the file.
- [ ] The `verify` and `browser-qa` skills say: name evidence files with the ticket or milestone
      id, under `.factory/artifacts/`, so they attach themselves. The `harness-cli` skill and
      `FORMATS.md` document the section and the command. `factory help ticket` and `help
      milestone` mention it.
- [ ] Existing projects receive the changed skills through `factory update`: the previous
      agreement hash is unchanged (the agreement does not change), skills refresh, VERSION and
      `test/template.lock` move.
- [ ] Tests cover: the hand command, the refusal, the duplicate, the auto-link on both moves with a
      near-miss id, the local-only mark, the JSON shape, and a milestone.
- [ ] `npm test` green.

## Notes

The user's words, 2026-09-03: "can't we put the ticket like a field that references the artifact
that verifies it, optional, and it could be multiple". Decisions in `.factory/memory.md`: a
section, not frontmatter; auto-link by id in the filename.

`## Checks` is written by `cmdTicketChecks` and `## Commits` is rewritten on every move by
`cmdTicketMove` in `madhoob-harness/bin/factory.mjs`; `readSection` reads a section. Follow those
exactly. The app (`madhoobing-harness-ui`) gets its own ticket for rendering, and reads the JSON
shape above, so keep the shape exactly as written.

## Commits

- 6768720 board: F014 evidence on tickets, decisions recorded
- a90297a F014: a ticket carries its evidence, the artifacts that prove it
- 6228d24 F014: the vendored copy and the app carry evidence on tickets

## Checks

- 2026-09-03 green: npm test (253 pass) on main after the merge; update . refreshed this repository; app re-embedded
