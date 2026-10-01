---
id: B039
title: Uninstall removes only what the harness put there
milestone: M12
blocked-by: []
waiting-on:
owner: agent
session: 5392c8a7-4280-4d15-8b8e-6ca2e9982089
---

## Goal

`uninstall` removes only files and entries the harness put there, and `init` keeps what the user changed.

## Done when

- [ ] Test: files `init` reported as left alone (`./factory`, `.githooks/pre-push`, `.codex/hooks.json`, a user `factory/` folder) survive `uninstall --force` (F3, F10).
- [ ] Test: a user hook inside `.codex/hooks.json` or inside a harness matcher group in `.claude/settings.json` survives; an edited `.githooks/pre-push` survives (F4).
- [ ] Test: uninstall from inside a project removes `outputStyle` and the output style file the same as from the harness bin (F5).
- [ ] Test: `uninstall --force` names `credentials.md` before it removes `.factory`.
- [ ] Test: `init` keeps a shim the user edited (F9).

## Notes

From the blind verification of B032 (`.factory/artifacts/verify-B032.md`), round 1.
