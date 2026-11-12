---
id: B060
title: The memory cap is a warning, not a refusal
milestone: M18
blocked-by: []
waiting-on:
owner: agent
session: 347d217e-32f5-48a6-a14c-c71a3d825e4e
---

## Goal

An agent can always record a decision. At 120 index lines the CLI warns and still writes.

## Done when

- [ ] `./factory memory add` and `supersede` at 120 lines or more write the entry, exit 0, and print a warning that names `memory retire`. A test that fails first proves it.
- [ ] The agreement line about the limit says that 120 is a target and that the CLI warns. The agreement tests and the lint pass.
- [ ] `memory list` shows the count against the target.

## Notes

- Audit finding R7. The index of this repo is at 120, and `memory add` refuses (factory.mjs near line 5280).
- Shipped-file change: follow the `harness-version-change` skill. One version for this ticket and the downgrade guard together.

## Commits

- 6f165a1 C036 B060 B061 F079 board: plan approved, milestone M18, Chrome off by default
