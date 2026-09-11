---
id: M000
title: parked findings
---

## Goal

Findings that are real but did not break the ticket they were found under. They wait here for the
user to promote, so they are neither lost nor allowed to grow the board on their own.

## Parked findings

- F043: The isolated web test shows `posix_spawn failed.` from the terminal with the current local dependencies. The milestone board works. Terminal startup is outside this change.

- F042 verification: `node scripts/web-check.mjs` passed 78 of 79 checks. The pasted image was saved, but its path did not appear in the terminal. Output: `FAIL and its path is typed into the terminal`. Terminal paste is outside the marketing template change.

- C016: The shared runner has existing broad ECR image-write and Parameter Store read permissions. Its existing deploy policy covers all Orbit services. The new app-release policy restricts registration and PassRole, but it does not remove these prior grants. Scope a separate access-hardening task across the runner's projects before removing shared permissions. See .factory/artifacts/verify-C016-release-access.md.
- C016: The performance baseline found two long-running madhoobdev browser processes consuming about 3.2 CPU cores. Their ownership was not confirmed before the user narrowed the task to a deployment trial. No process was stopped and no instance was resized. See .factory/artifacts/C016-performance-baseline.md.

- B020: The full app check stops in scripts/update-check.mjs:92. The update dialog's "See what changes first" button is outside the viewport. Playwright reports "locator.click: Timeout 30000ms exceeded" and "element is outside of the viewport". This happens before a terminal opens. The terminal fix does not change this dialog. The remaining checks run separately. See .factory/artifacts/verify-B020.md.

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

This is not a new finding. F026 already carries it and already waits on the user: "Create a Factory
API token at Orbit Settings, Tokens and place it as ORBIT_TOKEN in SSM /factory/orbit-env." Its
"Done when" list has the test for it. Kept here only as the live symptom, measured on the runner
today. Do not open a second ticket; F026 is the record.

### Playwright has no chrome on the factory runner, 2026-09-05
Found on AIPICK-6, the first real ticket with an attachment. The madhoobdev session tried to take
the screenshot its own "Done when" list asked for and got `TimeoutError: Timeout ... ms exceeded`.
It reported the cause itself: `npx playwright install chrome` was never run on the runner.

So a ticket whose proof is a screenshot cannot prove itself, on any codebase on this machine. C001
in madhoobdev went to done with that line unproven. Every future UI ticket meets the same wall, and
the `browser-qa` skill depends on it.

One command on the runner fixes it. It installs a browser, which is runner state, so it waits for
the user to say go.

### Nothing on the runner deletes anything, 2026-09-05
Measured while answering a question about stability. The runner has no cleanup job: no crontab for
`ubuntu`, no cron.d entry, and no timer beyond the Ubuntu defaults. So four things only grow:

- `.factory/inbox/<KEY>/` - the files a person attaches, downloaded by F032. 28K today.
- `.factory/artifacts/` - screenshots, recordings and reports. 2.1M in madhoobdev already.
- `/home/ubuntu/.cache/ms-playwright` - 1.3G of browsers.
- `/tmp` - 389M, with entries from 2026-09-02.

Disk today: 19G used of 96G, 78 free, 19 percent. The journal caps itself at the systemd default,
so logs are not the risk. At the present rate the disk is years away from full, so this is not
urgent. It is still unbounded, and an agent that records a screen recording for each ticket moves
the rate by a lot.

The proportionate fix is a retention rule, not a cleanup script per surface: drop an inbox folder
when its Orbit ticket reaches done, and age out artifacts over some number of days. Both need a
product decision on what the project keeps, so it waits for the user.

### The gate on main is real in cloud mode, and only there, 2026-09-05
Corrects an earlier entry in this file that said nothing enforces "never main". That was wrong.
Measured on AIPICK-6: at 13:07:17 the madhoobdev session ran `git push origin main` and
`.factory/hooks/cloud-guard.mjs` refused it. The attempt is in that project's outbox:

```
{"kind":"refused","command":"git push origin main 2>&1","rule":"git push to main or master","at":"2026-09-05T13:07:17.124Z"}
```

`cloud-guard.mjs` is a Claude Code PreToolUse hook. Its rule list refuses `git push --force`, a
push to main or master, `rm -rf` outside the project, DROP TABLE, DROP DATABASE, TRUNCATE,
`terraform destroy`, `sst remove`, and any command naming a stage called prod or production. It
writes each refusal to the outbox, so the bridge reports the attempt on the Orbit ticket.

What is true, and still worth the user knowing:

- The hook runs in Claude Code. Codex and OpenCode sessions on this runner do not get it. AGENTS.md
  already says so: the presence of `.claude/settings.json` hooks does not prove another runtime
  runs them.
- It matches on the command text, so it is a strong guard against an ordinary mistake, not a
  sandbox.
- `main` on `AliProgrammin/madhoobdev` has no branch protection. GitHub answers 403,
  "Upgrade to GitHub Pro or make this repository public to enable this feature", so the
  server-side rule cannot be set on a private repository on the present plan.
- The `factory-<name>` deploy key has write access to the whole repository.

So the defence today is one client-side hook in one runtime. A `pre-push` git hook in each checkout
would hold for every runtime and cost nothing. That is a change to the runner, so it waits for the
user.


### The runner has no git identity, 2026-09-05
Measured on all five checkouts: `git config --get user.name` and `user.email` are empty, and there
is no `/etc/gitconfig` and no `~ubuntu/.gitconfig`. `git var GIT_AUTHOR_IDENT` in madhoobdev
answers `Ubuntu <ubuntu@ip-172-31-80-6.ec2.internal>`.

So the next commit on that machine is authored by `Ubuntu`, not by the user. AGENTS.md says
"Commit under the user's git identity alone", and nothing on the runner makes that true.

The C001 commit today did land as `aliprogrammin <haaamcar@gmail.com>`, so that agent set the
author for that one commit by hand. That is luck, not configuration, and it will not repeat.

The fix is two lines of `git config --global` on the runner. The name and the email are the user's
to choose, so it waits for them.

### The runner's ECR grant is wider than its own inline policy, 2026-09-05
`factory-runner-role` carries an inline policy `factory-deploy-orbit` scoped tightly: ECR push and
pull on the single repository `orbit-prod`, and `ecs:UpdateService` and `ecs:DescribeServices` on
`orbit-prod/*` alone. That scoping is good.

It also carries the AWS managed policy `AmazonEC2ContainerRegistryPowerUser`, which grants those
same ECR actions on `Resource: *` - every repository in account 879381253378, not just
`orbit-prod`. The managed policy makes the careful inline scope moot for ECR.

Nothing has used it, and no other project declares a deploy target. Dropping the managed policy
leaves the inline one doing exactly what it says. That is a change to the runner's role, so it
waits for the user.
