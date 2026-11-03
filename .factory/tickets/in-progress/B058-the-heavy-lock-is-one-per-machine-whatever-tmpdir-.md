---
id: B058
title: The heavy lock is one per machine whatever TMPDIR says
milestone: M16
blocked-by: []
waiting-on:
owner: agent
session: 63b89d87-b743-43c7-8707-a00f9d99062b
---

## Goal

Two heavy checks never run at the same time on one machine, even when the two processes have different TMPDIR values.

## Done when

- [ ] Two `verify run --heavy` calls with different `TMPDIR` values run one after the other. Proved by a test.
- [ ] Tests can still give each test its own lock, through a documented override, so a test never waits for a real session.
- [ ] Help text names the lock location.

## Notes

Blind verification of M16, line 4 gap: the lock file is in os.tmpdir(), so a sandbox with its own TMPDIR gets its own lock.

