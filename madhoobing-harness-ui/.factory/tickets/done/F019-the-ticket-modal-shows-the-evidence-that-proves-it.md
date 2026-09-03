---
id: F019
title: the ticket modal shows the evidence that proves it
milestone:
blocked-by: []
waiting-on:
owner: agent
---

## Goal

A person reading a ticket in the app sees its proof under its body: the screenshots, the video,
the verification report, each one openable.

## Done when

- [ ] The ticket modal lists every entry of `evidence` from `factory ticket show --json`: date,
      path, note, and exactly `(local only)` when `local` is true. A ticket with no evidence shows
      no section, and an older CLI with no `evidence` field gives an empty list.
- [ ] Each entry opens: a png as an image, an mp4 or webm as a video, an md rendered, an html page
      in the app's browser tab, anything else in the owning app.
- [ ] Escape closes the proof first and the ticket second.
- [ ] Typecheck, vitest and the check scripts stay green, and one check covers a ticket with three
      kinds of evidence.

## Notes

The CLI side is F014 on the harness board, which fixed the JSON shape `evidence: [{ date, path,
note, local }]`. `src/main/factory.ts` shells the CLI with `--json`. The proof viewer reuses the
artifacts viewer's classes.

## Commits

- 354a69e board: F019 evidence in the ticket modal
- 466b6cd F019: the ticket modal shows the evidence that proves it
- 2a990f1 board: F019 ticket written

## Checks

- 2026-09-03 green: typecheck exit 0; vitest 19 pass; npm run build green; scripts/evidence-check.mjs 16/16 on main after the merge and a rebuild
