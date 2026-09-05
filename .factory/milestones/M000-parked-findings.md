---
id: M000
title: parked findings
---

## Goal

Findings that are real but did not break the ticket they were found under. They wait here for the
user to promote, so they are neither lost nor allowed to grow the board on their own.

## Parked findings

- 2026-09-05, C004: madhoobdev at ee09f372 has seven existing lint errors and five warnings in portfolio source. Its default lint also scans the installed .factory CLI and adds one warning. Content validation and production build pass. Source files remain unchanged. See .factory/artifacts/C004-madhoobdev-setup.md. A separate portfolio task can fix the errors; a harness task can address lint inclusion without editing app source.

- 2026-09-01, from B002's blind verification: **a crash mid-init leaves a half-written repository
  and reports nothing.** With a regular file where `.claude/skills/unslop/` should be a folder,
  init exits 4 with an `ENOTDIR`, having already written `AGENTS.md`, `.claude/settings.json`,
  `.claude/hooks/` and part of `.claude/skills/`, but no `.factory/`, no `./factory` and no
  `CLAUDE.md`. Nothing pre-existing was destroyed - the verifier checked with md5 - so this is an
  unreported outcome rather than a deletion. The odd precondition is why it is parked. The partial
  state also shows `review-gates` installed without being asked for, which suggests init copies the
  whole catalogue and prunes after.

- 2026-09-01, from B002's blind verification: **an empty `.claude/skills/<name>/` folder turns an
  optional skill on.** Init writes the harness SKILL.md into it and reports the write, so the
  report is honest. The question is whether an empty folder should count as consent.

- 2026-09-01, from building B003: **`refreshHooks` cannot retire a hook.** If a hook is ever
  dropped from the template, every project keeps its copy and its settings entry for good. Skills
  already have an answer for this - the `RETIRED` list and the drift scan - and hooks have nothing
  equivalent. Nothing is broken today, because no hook has ever been retired.

- 2026-09-01, from building B003: **`update` creates `.factory/agents/` without reporting it.**
  The report lists files, not directories, so this matches how the ticket folders are already
  handled. Consistent, but a reader of the JSON cannot tell the directory arrived.

- 2026-09-01, from B003's second verification round: **the board hook cannot commit its own
  arrival.** After `update`, `.githooks/`, `.gitignore` and `.claude/settings.json` are left for a
  human, because the hook commits only `.factory/` and the launcher. That restriction is deliberate
  and is what stops it ever taking source. But it means a clone of a freshly updated project has no
  commit-msg hook until somebody commits, and the update output does not say so.

- 2026-09-01, from B003's second verification round: **a user who writes `.factory/plans/` in
  exactly the harness's words has it withdrawn.** Literal matching cannot tell their line from
  ours. The alternative - not withdrawing our own retired rules - is worse, and this is the cost.

- 2026-09-01, from B003's second verification round: **appending to a CRLF gitignore produces mixed
  line endings.** The board is freed correctly either way.

- 2026-09-01, from closing F006 and F008: **the done-move warning and the new verification tiers
  now disagree.** `ticket move <id> done` warns when a ticket has no `verify-<id>.md` report. That
  rule came from C026, when every ticket was meant to get one. The tier decision made the same day
  says low and normal work does not need blind verification, so a missing report is now a
  legitimate state and the warning is noise on most tickets. Decide which rule wins: drop the
  verify half of the warning, or make it fire only for work the agent marked high.

- 2026-09-01, from building B003: **`uninstall` run from a vendored CLI still degrades.** With no
  templates beside it the hook sweep finds nothing, so `.githooks/commit-msg` and the output styles
  survive an uninstall. The hardcoded `keep-going.mjs` line means the stop hook at least goes. This
  predates B003 and B003 did not make it worse.

### From B004's blind verification, 2026-09-02
- The vendored `.factory/cli.mjs` has no catalogue, so its `skills list` omits a project-owned
  same-named skill, and its `skills disable` says "no skill" instead of "yours". Nothing is written.
- The agreement's skills region keeps a project-owned required skill listed until something else
  triggers a rewrite. `update` with nothing to refresh does not rewrite the region.
- The `yours` error hint prints the shim as a long relative path when run from another directory.

### The keep-going hook has no notion of a session goal, 2026-09-02
The agreement says work to a session goal and do not start an unrelated ticket. The hook reads
the board alone, so once the goal's tickets are done it pushes the next unblocked ticket from any
milestone, twice in one turn, while a plan for the goal the user asked for waits for their go.
`ticket wait` on the waiting ticket is the only recorded stop it accepts. A goal the hook can
read - a file the orchestrator writes when the user names the goal - is the missing piece. Belongs
with B001 and the engine work in F001.

- B010, 2026-09-05: local factory update still reports retired secrets-skill references in memory, test source, the app vendored CLI, and its skills check script. This warning was present before the wait-rule fix. Review separately; do not rewrite historical records as part of this task.

### The bridge's Orbit token is the user's own Admin account, 2026-09-05
Found while building F032. The bridge skips any comment written by its own Orbit user
(`factory-bridge/bridge.mjs:324`, `if (c.authorName === state.me.name) continue;`). On the factory
runner that user is `Admin` (`103843@beyon.com`), which is the user's own account: `app.whoami`
returns `{"name":"Admin"}` and `~/.factory-bridge/state.json` holds `"me": {"name": "Admin"}`.

So every comment the user writes on an AIPICK ticket as Admin is treated as the bridge's own and
ignored. That silently breaks three things in production: answering a question, `route to <name>`,
and F032's new path where a file attached with a reply reaches the session.

`factory-bridge/README.md` already states the rule: "Give the bridge its own user; ours is
Factory." The evidence browser does sign in as `factory@orbit.app`. The PAT does not match it.

The fix is config, not code: create an Orbit user for the factory, mint its PAT with the scopes the
bridge needs (including `attachments:read`), and put it in the SSM parameter `/factory/orbit-env`.
That is the user's own external state and their credential to place, so it is parked, not done.
