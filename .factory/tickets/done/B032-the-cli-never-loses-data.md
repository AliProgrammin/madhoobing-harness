---
id: B032
title: The CLI never loses data
milestone: M12
blocked-by: []
waiting-on:
owner: agent
session: 5392c8a7-4280-4d15-8b8e-6ca2e9982089
---

## Goal

No CLI command loses a user's text or file.

## Done when

- [ ] Test: 8 parallel `memory add` keep 8 entries (audit C1).
- [ ] Test: unknown text in `memory.md` and `progress.md` survives `memory add`, `report` and `goal done` (C2, C3).
- [ ] Test: `uninstall --force` from inside a project removes every harness hook entry and keeps an edited `AGENTS.md` and `CLAUDE.md`, and names `credentials.md` before it removes `.factory` (C4, C5).
- [ ] Test: a newline in a title, owner or command is refused (C6). A `../` in a session id is refused (C8).
- [ ] Test: a CRLF ticket keeps its title and owner (C7).
- [ ] Test: `init` keeps a user's own `./factory` file that is not a shim (C9).
- [ ] This repo's `.factory/version` matches its CLI and the false 'harness behind' line is gone.

## Notes

Risk: high (data). Blind verification on its own.

## Checks

- 2026-10-01 green: node --test madhoob-harness/test/*.test.mjs factory-bridge/test/*.test.mjs

## Commits

- 9a597fe B032 The CLI never loses data
- ce6702c board: B032 to in-review
- 6a57acb M12 File B038-B041 from the B032 blind verification and the B031 review

## Evidence

- 2026-10-01 .factory/artifacts/verify-B032.md
