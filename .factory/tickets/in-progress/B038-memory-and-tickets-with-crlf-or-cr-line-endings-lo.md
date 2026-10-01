---
id: B038
title: Memory and tickets with CRLF or CR line endings lose nothing
milestone: M12
blocked-by: []
waiting-on:
owner: agent
session: 5392c8a7-4280-4d15-8b8e-6ca2e9982089
---

## Goal

A memory file or ticket with CRLF or CR-only line endings keeps every entry, title and owner.

## Done when

- [ ] Test: `memory add` and `memory index` on a CRLF and on a CR-only `memory.md` keep every entry and give the next free id (verify-B032 F1, F1b).
- [ ] Test: a CR-only ticket keeps its title and owner, and `own`, `wait`, `block` work on it; `next` does not give a person's CR-only ticket to the agent (F8).

## Notes

From the blind verification of B032 (`.factory/artifacts/verify-B032.md`), round 1.
