# F007 blind verification, 2026-09-01

One round, failed, fixed, and the failure re-checked by hand. F007 was verified while smaller work
the same day was not, because it changes the ticket model everything else stands on - which is the
tiered rule working rather than ceremony spent evenly.

The verifier got the requirements alone and built scratch projects to break them.

| # | Requirement | Verdict |
|---|---|---|
| 1 | `cancelled` and `blocked` lanes, cancelled stays searchable, `next` returns neither | PASS |
| 2 | Ownership, `next` skips other owners, set and clear | PASS - no trapdoor, `--as` returns it |
| 3 | Milestone completion by required tickets, cancelled and person-owned never block | **FAIL, now fixed** |
| 4 | Shape warnings, never a refusal | PASS - every path exits 0, cycles never hang |
| 5 | Discoverable through help | PASS, with a docs gap now closed |
| 6 | `npm test` green | PASS |

## The failure

A milestone declaring `requires: [F001, F002, F003]` that then cancelled F002, or handed F003 to a
person, could never complete. The excuse for cancelled and person-owned work applied only when
`requires:` was empty, so the field added to escape that trap reintroduced it on its own path -
the exact thing the function's own comment says it exists to prevent.

Nothing warned at the moment it happened either. Cancelling a required ticket printed a generic
hint and never named the milestone it had just stranded.

Fixed: one `movable` predicate now filters both candidate sets, and `ticket move <id> cancelled`
and `ticket own <id> <person>` both name the milestone and the repair command as it happens.
Re-checked by hand: the milestone completes on F001 alone, and the completion hint reads "every
ticket M1 requires, less what is cancelled or owned by a person, is in done/" while naming both
excused tickets.

## Four reporting defects, all fixed

- A completion hint claimed every ticket was in `done/` on a board where one sat in `cancelled/`
  and another in `todo/`. Cosmetic, and untrue, which this codebase does not do.
- `still outstanding:` printed with nothing after it when only a ghost requirement held a
  milestone open.
- A required ticket belonging to another milestone was reported as "not on the board at all". It
  now reads "(in M2), which is not in M1".
- **The one board state a session could not read its way out of.** A dependency cycle said only
  "5 items blocked... which do not exist or are not in done/". The verifier found this by
  comparing it against the cancelled-blocker message, which is excellent, and noticing the gap.
  `next` now detects the ring, prints it, and names the escape.

## The platform-sync failure it caught

The agreement and the `harness-cli` skill still taught four statuses and a front matter with no
`owner` and no `waiting-on`, while the scaffolded ticket already wrote both. The agent reads those
every session. A document that contradicts the board is worse than one that says less. Fixed in
commit `4a86b53`.

## Left open on purpose

**B001 stays open.** Asked directly whether ownership closed it, the builder said no - half. It
closes the missing-record half, but B001's list requires the fix to live in an engine file that
does not exist yet, and two sessions that both leave a ticket as `owner: agent` still collide.

224 tests, up from 192 at the start of the day.
