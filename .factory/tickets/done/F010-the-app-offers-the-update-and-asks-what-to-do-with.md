---
id: F010
title: the app offers the update and asks what to do with it
milestone:
blocked-by: [F009]
waiting-on:
owner: agent
---

## Goal

Opening a project in the app whose harness is behind puts that fact in front of the user, with the
choice in their hands rather than buried in a terminal line nobody reads.

## Done when

- [ ] Opening a project that is behind shows a modal saying so, without being asked.
- [ ] The modal names what arrives with the update, in plain words: the hooks, the agreement, the
      board's ignore rules, the CLI.
- [ ] It offers the real choices, not one button: update now, see what changes first, or not now.
- [ ] "Not now" is remembered for that project and that version, so the modal does not ask again
      every time the app opens. A newer version asks again.
- [ ] Choosing update runs `factory update` and shows exactly what the CLI reported, including any
      warning - a board buried by the project's own ignore rule must reach the user's eyes.
- [ ] A project that is current shows nothing.
- [ ] An update that fails says what failed and leaves the project working.

## Notes

The app is `madhoobing-harness-ui`, Electron and React. `src/main/factory.ts` already shells the
CLI with `--json` through `execFile` (:41), which is the whole bridge this needs - the modal reads
whatever F009 puts in the `next` or `help` envelope.

`src/renderer/src/components/` already holds modal-shaped components: `NewProject.tsx` and
`Palette.tsx`. Follow whichever of those matches, rather than inventing a third pattern.

**Why a modal and not a banner.** A banner is the shape that gets ignored, and being out of date is
not a background fact - on 2026-09-01 all six projects on this machine were behind, none of them
said so, and the whole durability set shipped that day reached none of them. A person has to be
asked once, and then left alone.

**Why it asks rather than updates.** `update` rewrites the vendored CLI, the hooks, the agreement
and the project's `.gitignore`. Those are the project's files. Silent updating is how a tool loses
somebody's trust in one move, and this harness warns rather than acts. "See what changes first" is
the option that earns the trust: it can run the same command the CLI already has and show the
report without writing.

**One hazard to handle rather than discover.** `update` on a dirty working tree mixes harness
changes into whatever is in flight. Agentic-lab had 15 uncommitted files when this was measured.
The modal should say so when the tree is dirty, and let the user decide anyway.

Blocked by F009 because there is nothing to show until a project can tell that it is behind.

## Commits

- fd505b7 board: F009 new, F010 new
- fe5f329 board: F013 filed, F010 and F013 in progress
- 93778ed F010: the app offers the harness update and asks what to do with it
- c8d80f9 F010: the app carries the harness the modal reads

## Checks

- 2026-09-02 green: root npm test (243 pass); app typecheck exit 0; vitest 17 pass; npm run build green; scripts/update-check.mjs 33/33 after re-embed
- 2026-09-02 green: scripts/update-check.mjs 33/33 on main after the re-embed and the goHome fix, watched to the end
