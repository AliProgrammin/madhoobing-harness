# Audit 2026-11-10 - update, rollout and release path

Scope: `factory update`, `init`/`create`, the release mirrors, and the three release skills.
Harness source: `madhoob-harness/bin/factory.mjs`, VERSION 30. All line numbers are in that file
unless a path is given.

Method: code read of the full update path, five upgrade rehearsals on clones in a temp folder,
twelve synthetic cases on a fresh scaffold, and a read-only hash scan of the 16 harness projects
on this machine. No file in this repository or in a real project was changed. The temp folder
was deleted at the end.

Severity: critical = project content lost. high = wrong state that an agent acts on.
medium = drift or a gap in the release process. low = cosmetic or by design.

## Summary

| Id | Severity | Finding | Hits a real project today |
|----|----------|---------|---------------------------|
| C1 | critical | update deletes project lines inside the skills region of AGENTS.md and says "kept as yours" | yes: my-marketing (no git) |
| C2 | critical | settings merge drops project hook commands and says "yours kept" | no (latent) |
| C3 | critical | update overwrites a project's own `./factory` script | no (latent) |
| C4 | critical | update replaces a harness skill folder whole: project edits and added files go | no (latent) |
| H1 | high | no downgrade guard: an older harness rewrites a newer project | yes: installed app carries 28, three projects run 30 |
| H2 | high | a kept agreement leaves a split install: old rules, new CLI, project.md not imported | yes: my-marketing, archieve/marketing |
| M1 | medium | update is not atomic; one case never recovers (`factory` is a folder) | no |
| M2 | medium | a retired or unknown stamped skill stays installed and is never reported | no |
| M3 | medium | no test holds the app bundle equal to the source; installed app is 2 versions behind | yes |
| M4 | medium | nested board `madhoobing-harness-ui/.factory` (version 23) | yes |
| M5 | medium | release steps: 6 gaps | yes |
| M6 | medium | this repository is not what `update` produces at version 30 | yes |
| L1-L6 | low | see below | - |

## 1. What update does to each file class

Order of work in `cmdUpdate` (3146-3329). Steps 1 to 9 write before the "anything to do" check
(3237). Steps 10 and 11 write after it.

| # | Surface | Action | Code |
|---|---------|--------|------|
| 1 | hooks in `.factory/hooks`, `.claude/hooks`, `.codex`, `.cursor`, `.opencode/plugins`, `.githooks` | missing: write. Equal: skip. Hash in `PRIOR_HOOK_HASHES`: replace. Other: keep, report "kept as yours". Retired hook with known hash: delete | `refreshHooks` 2661 |
| 2 | `.claude/output-styles/*.md` | same rule, but the prior list is empty | `refreshClaudeFiles` 2765, 2795 |
| 3 | `.claude/agents/*.md` | same rule with `SHIPPED_AGENT_HASHES` | 2765 |
| 4 | `.agents/skills` | make the link when nothing is there. Keep and warn when the project has a folder | `linkCodexSkills` 2822 |
| 5 | `.claude/settings.json` | missing: write. Unparseable: keep. Else merge by event | `mergeSettings` 2846 |
| 6 | `.opencode/opencode.json` | add the plugin entry, keep the rest | 2899 |
| 7 | agreement (`AGENTS.md` or `.factory/working-agreement.md`) | equal: skip. Known hash or no unknown line: replace, keep tool blocks, re-render region. Else keep and list the lines | `refreshAgreement` 3116 |
| 8 | `.factory/project.md` | write once when missing. Never changed after | `ensureProjectRules` 3138 |
| 9 | `.factory/agents/.gitkeep`, `core.hooksPath`, `.gitignore` | make folder; set hooksPath when unset; remove retired harness ignore lines, append missing rules, warn on a project rule that hides the board | 3176-3183, 711 |
| 10 | `.factory/cli.mjs`, `.factory/version`, `.factory/state/source`, `./factory` | replace when any of them differs from this harness | `installCli` 1818, 3266 |
| 11 | harness skills (`harness: true`) | missing non-optional: install. Different tree: delete folder, copy template. Then re-render the skills region | `staleSkills` 593, `refreshSkills` 618 |
| - | tickets, milestones, memory.md, memory-archive.md, credentials.md, config, progress.md, plans, artifacts | never read for writing, never written | verified, section 3 |
| - | skills with `scope: project`, skills with no stamp | never written. Listed in the region (`scope: project`) or named "kept" (same name as a harness skill) | 417, 445 |
| - | a project's own `AGENTS.md` beside `.factory/working-agreement.md`, `CLAUDE.md` | never written by update | verified, case A16 |

Silent skips: a harness skill the project does not have and that is optional (by design); every
surface when the CLI runs from inside a project (`NO_TEMPLATES`, reported).

## 2. Findings

### C1 - critical - update deletes project lines inside the skills region, and reports the file as kept

Repro (clone of my-marketing, version 18, with the real `SKILL.md` frontmatter of its own skills):

```
node madhoob-harness/bin/factory.mjs update --dry-run
  ...
  AGENTS.md rewritten
  kept as yours: AGENTS.md, .agents/skills
  AGENTS.md has lines the harness never shipped, so update leaves it. Move these lines ...
node madhoob-harness/bin/factory.mjs update
git diff AGENTS.md
-- `brand-studio` - the locked post theme (off-white grid, dark cards, green accent) + the Remotion engine ...
-- `usecase-carousel` - the use-case zine carousel recipe in the same theme
-- `hyperframes-studio` - second render engine (HyperFrames) for the same theme
-- `ig-manager` - the posting script: Instagram publish flow, approval gate, scheduling, growth playbook
-- `voice-reel` - narrate a reel in Ali's cloned voice ...
-- `explainer-reel` - end-to-end workflow: AI topic -> research + fact check -> ...
-- `zernio-publish` - post or schedule finished content to Instagram ...
-- `brand-manager` - run the personal brand: check the page through Zernio ...
-- `agent-reach` - no-login trend research: web pages (Jina Reader) ...; never add cookies
+- `parallel-agents` - several agents side by side, without collisions in ports, stacks or commits
```

Result: 9 project-written lines are gone. 5 skills (`brand-studio`, `usecase-carousel`,
`hyperframes-studio`, `ig-manager`, `agent-reach`) have no `scope: project` stamp, so the new
region does not list them at all. The agreement no longer names them. The other 4 come back
under "Skills this project learned" with the menu line, and the hand-written text (for example
"never add cookies") is gone. The file also ends with the heading
`## Skills this project learned` twice. my-marketing has no git, so the loss cannot be undone
there. The read-only scan (section 4) confirms the same 5 names on the real project.

Cause: `writeRegion` (501-516) replaces all text between the markers. `refreshSkills` (625)
calls it for every stale skill, also when `refreshAgreement` returned `kept-yours` (3127). The
report at 3211-3219 says "update leaves it".

Fix:
1. In `writeRegion`, compare each `- \`name\` - text` line of the old region with the lines
   `renderRegion` can produce. Move every other line below the close marker (or into
   `.factory/project.md`) before the write, and name them in the report.
2. List a skill folder with no stamp in the region under its own heading, with its
   `description`, so an own skill is never unnamed.
3. Report "AGENTS.md: body kept, skills region rewritten" in place of "kept as yours".
4. Test: a region with a hand-written line survives `update`, `skills sync`, `skills enable`.

### C2 - critical (latent) - the settings merge drops project hook commands

Repro (fresh version 30 scaffold; `.claude/settings.json` edited, one harness timeout changed
so the merge runs):

```
Stop[0].hooks += {command: "node scripts/my-own-stop-check.mjs"}     # same group as claude.mjs
Stop += {hooks: [{command: "node tools/notify-claude.mjs"}]}          # own entry, own script
Stop += {hooks: [{command: "sh scripts/lint.sh"}]}
node madhoob-harness/bin/factory.mjs update
  .claude/settings.json (factory hook entries and output style merged, yours kept)
git diff
-            "command": "node scripts/my-own-stop-check.mjs"
-            "command": "node tools/notify-claude.mjs"
```

Only `sh scripts/lint.sh` and the `permissions` key stayed.

Cause: 2867-2878. `ours(entry)` is true when any command of the group contains a shipped base
name as a substring (`claude.mjs`, `engine.mjs`, `codex.mjs`, `cursor.mjs` ...). The whole
group is then replaced. So a project command in a harness group goes, and a project script
whose name ends in a shipped base name goes.

No real project is hit today (scan of 16 settings files: 0 commands at risk).

Fix: match one command at a time, on the exact shipped path (`/.factory/hooks/<name>` or
`/.claude/hooks/keep-going.mjs`). Keep each other command of a mixed group in its own entry.
`stripOurHooks` (2983) already works per command; use the same rule.

### C3 - critical (latent) - update overwrites a project's own `./factory`

Repro (fresh scaffold, `./factory` replaced by a 4-line wrapper that loads `.env.local`):

```
node madhoob-harness/bin/factory.mjs update
git diff -- factory
-# our own wrapper: load env, then run the CLI
-. ./.env.local
-exec node .factory/cli.mjs "$@"
+exec node "$(dirname "$0")/.factory/cli.mjs" "$@"
```

Cause: `cliIsCurrent` (1850) is false for any `./factory` that is not the current shim, and
`installCli(root)` at 3266 runs without `keepTheirs`. `init` has the guard (1833, audit C9);
`update` does not. The wrapper is rewritten on every update, also when the CLI is current.
All 16 real projects have a harness shim today.

Fix: `installCli(root, true)` in update, report `factory (yours)` under kept, and let
`cliIsCurrent` accept a non-shim file.

### C4 - critical (latent) - a harness skill folder is replaced whole, with no ownership check

Repro (fresh scaffold; 3 lines added to `.claude/skills/grill/SKILL.md`, and a new file
`.claude/skills/grill/team-notes.md`):

```
node madhoob-harness/bin/factory.mjs update --dry-run
  .claude/skills/grill
  AGENTS.md rewritten
node madhoob-harness/bin/factory.mjs update ; git status --short
 M .claude/skills/grill/SKILL.md
 D .claude/skills/grill/team-notes.md
```

No "kept", no warning. Hooks, subagents and the agreement have shipped hashes; skills have
none (`refreshSkills` 618-624 does `rmSync` then `cpSync`).

Check on real data: for each skill and hook file that the five rehearsals overwrote, the blob
before the update exists in the harness git history (`git cat-file -e`). So no real project had
an edited harness skill. The risk is for the next edit.

Fix: generate a tree hash for each shipped version of each skill in
`scripts/shipped-hashes.mjs`. Unknown tree: keep and report, as for a hook. At minimum, keep
files that no template version shipped.

### H1 - high - no downgrade guard

Repro A (harness of version 26 from `git archive`, on a version 30 scaffold):

```
node old26/madhoob-harness/bin/factory.mjs update
cat .factory/version            -> 26
git status --short              -> M cli.mjs, version, 4 skills, AGENTS.md (region)
  kept as yours: .factory/hooks/engine.mjs, AGENTS.md
./factory slot list             -> error: no command 'slot'
./factory memory retire D001 x  -> error: memory takes: add, supersede, show, list, index, migrate
```

The version 30 agreement and engine stay, and name commands that the version 26 CLI does not
have. A version 26 CLI also does not read `memory-archive.md`, so `memoryNextId` can give out
an id that the archive holds (not run; from the code).

Repro B (same old harness, one skill switch on a version 30 project):

```
node old26/madhoob-harness/bin/factory.mjs skills enable unslop
git diff AGENTS.md
-- `parallel-agents` - several agents side by side, without collisions in ports, stacks or commits
-Grill it, agree it, work it, look at it. Build a mock during grilling ...
+Grill it, agree it, work it, look at it. Offer a mock during grilling ...
```

Why it matters now: `/Applications/Harness.app` carries VERSION 28 (source is 30).
Agentic-lab, orlan-claude and this repository run 30. The app's update button is safe: it shows
only when `help` reports `behind` (`madhoobing-harness-ui/src/core/factory.ts:525`). A skill
switch or a `skills sync` through the embedded CLI is not guarded. Not verified: which app
screens call `skills enable`.

Cause: `cmdUpdate` and `writeRegion` never compare `.factory/version` with `VERSION`.

Fix: when the project version is higher than `VERSION`, `update`, `skills enable|disable|sync`
refuse with "this harness is older than the project" unless `--force`.

### H2 - high - a kept agreement leaves a split install

Seen in the my-marketing rehearsal. After update: CLI, hooks, skills and `.factory/version`
are 30. `AGENTS.md` body stays at version 18. `.factory/project.md` is written, but the
version 18 body has no `@.factory/project.md` import, so no agent reads it
(`AGENTS.md imports project.md: False`). `help` no longer says "behind". Each later `update`
repeats the "move these lines" text; `next` and `status` say nothing.

The same holds for `Desktop/archieve/marketing` (3 unknown lines, read-only scan).

The 6 lines that block the refresh in my-marketing are one heading and five bullets of a
hand-written "Skills this project learned" block below the region.

Fix: the unknown lines are whole lines the harness never shipped. Move them to
`.factory/project.md` under a dated heading, refresh the agreement, and report what moved. Or
keep the manual step and show `agreement: kept at version N` in `status` and `next`.

### M1 - medium - update is not atomic

Steps 1-9 of section 1 write before the CLI and the skills. A stop in between leaves new hooks
with an old CLI. A second run repairs it, because each surface is compared by content. Checked:
a second update is a no-op in all five rehearsals.

One case does not recover (A3, `./factory` is a folder):

```
node madhoob-harness/bin/factory.mjs update
error: EISDIR: illegal operation on a directory, open '.../a3/factory'     exit 4
git status --short  ->  M .factory/cli.mjs
node madhoob-harness/bin/factory.mjs update
error: EISDIR: illegal operation on a directory, read                      exit 4
```

Cause: `cliIsCurrent` (1843) reads `./factory` without `isShim`; `installCli` writes the CLI
and the version before the shim. Fix: C3's fix covers it.

### M2 - medium - a retired or unknown stamped skill stays installed

Repro (A6): folders `secrets` and `lavish` with `harness: true` in a version 30 project.
`update` leaves both. `./factory skills list` prints `on secrets`, `on lavish`.
`./factory skills drift` prints "nothing in this project teaches a tool it is not supposed to
use", because 872 skips a retired skill that is installed.

No real project has such a folder (scan of 16 projects: 0).

Fix: `update` removes a stamped folder whose name is in `RETIRED` and whose tree hash is a
shipped one (needs C4's hashes); it reports any other stamped folder that the catalogue does
not have.

### M3 - medium - the app bundle has no automated equality check

Now equal: `diff -rq madhoob-harness/bin madhoobing-harness-ui/resources/harness/bin` and the
same for `templates` print nothing. But no test asserts it (`grep` of both test folders: the
only hit is a fixture). `.factory/cli.mjs` and the hash block do have tests
(`test/cli-safety.test.mjs:219`, `:633`).

Installed apps: `Harness.app` 28, backups 27, 25, 22. A project made in the app today starts
at 28.

Fix: one test in `madhoob-harness/test` that walks both trees and fails on a difference.

### M4 - medium - the nested board `madhoobing-harness-ui/.factory` (version 23)

What an agent with its working folder in `madhoobing-harness-ui` gets:

- `CLAUDE.md` there imports the nested `AGENTS.md`: the version 23 agreement body (29 lines
  differ from the root). Claude Code also loads the root `CLAUDE.md` from the parent folder. So
  the agent reads two agreements that disagree (for example "Offer a mock" against "Build a
  mock", no `project.md`, no slots, no heavy-check rules).
- `.claude/settings.json` there runs the version 23 hooks in `madhoobing-harness-ui/.factory/hooks`
  (engine, claude and codex differ from the template; no cursor hook).
- `./factory` there is the version 23 CLI on the nested board: 7 todo tickets B009-B015 and
  C001 in review. The root board has other tickets with the same ids B009-B015. A commit
  subject "B012 ..." then names two tickets.
- The root `./factory` started from inside that folder also lands on the nested board:
  `findRoot` (235-243) takes the first `.factory/tickets/todo` on the way up.
- The stop hook pushes that agent to the stale nested tickets.

Harm: wrong rules, wrong board, ticket id collisions. No data loss. The scan says a version 30
update of that folder is clean (agreement: all lines shipped; hooks: all known).

Fix: decide once. Either move the open nested tickets to the root board and remove the nested
`.factory`, `AGENTS.md`, `CLAUDE.md`, `.claude/settings.json`, `.codex`, `.githooks`,
`factory`; or update it in each release.

### M5 - medium - the three release skills: gaps and order

The order is right for the hashes: version, hash block, CLI mirror, lock, tests, bundle. The
hash script writes into `bin/factory.mjs`, and the mirror and the bundle copy that file after.

Gaps:

1. Nothing says "commit before a project or the app gets the file". The hash script reads git
   history plus the disk. A copy that reaches a project between two commits has no hash. The
   hand-written lists already carry such cases ("Shipped through the app's embed between
   commits", 2507, 2571).
2. Step 3 of `harness-version-change` mirrors the CLI, skills and the agreement by hand. It
   does not name hooks, `.githooks`, `.codex`, `.cursor`, `.opencode`, `settings.json` or
   `.claude/agents`. See M6.
3. "Put each agreement edit into `madhoobing-harness-ui/AGENTS.md`" is a manual third copy. It
   is 7 versions behind (M4).
4. `test/template-lock.mjs` always rewrites the lock. Step 4 without step 1 makes the test
   "VERSION rises whenever the template changes" pass with no new version. The rule "if the
   current version has not shipped, extend its note" needs a fact nobody records: version 30
   is in Agentic-lab and orlan-claude now.
5. The bundle check is manual (M3). The installed app is a separate manual build.
6. `harness-rollout` step 3 copies a template file over a kept file by hand. For `AGENTS.md`
   that also needs `skills sync`, which only step 4 names.

Forgotten most easily: the app bundle and installed app, the nested UI copy, and the mirrors
that step 3 does not list.

One command can do it. Proposal: `node madhoob-harness/scripts/release.mjs`:

1. Fail when the template hash differs from the lock and VERSION is equal to the lock version,
   or when `VERSION_NOTES[VERSION]` is missing.
2. Write the hash block.
3. Run `bin/factory.mjs update` on this repository (CLI mirror, hooks, skills, agreement,
   settings in one pass, by the same code every project gets) and on `madhoobing-harness-ui`
   while its board exists.
4. Print the `diff -rq` of the bundle, stop on a file that is only in the bundle, then copy
   `bin/` and `templates/`.
5. Write the lock.

And `release.mjs --check`, read-only, as a test in `npm test` and in `.githooks/pre-push`:
CLI mirror equal, bundle equal, hash block current, lock current, note present,
`.factory/version` equal to VERSION, `update --dry-run --json` on this repository reports
`updated: false`.

### M6 - medium - this repository is not a version 30 install

`.factory/version` is 30 and `.factory/cli.mjs` is byte-equal to the source. But
`.claude/skills/red-team-review` and `.claude/agents/red-team-reviewer.md` are absent. Update
installs both in every other project (orlan and my-marketing rehearsals). So the repository
was mirrored by hand, not by `update`. Hooks, `.githooks`, `.codex`, `.cursor`, the OpenCode
plugin, the output style and the agreement body are equal to the template. `settings.json`
differs only in key order.

Fix: step 3 of the proposal in M5.

### Low

- L1. `templates/basic/.factory/state/heartbeat/` is an empty, untracked folder in the source
  and in the bundle. `create` copies it into each new project. Harmless; it is the trap the
  `harness-version-change` skill describes, minus the file.
- L2. A harness section that a project deleted from `AGENTS.md` comes back with no note (A8).
  By design (D135); say so in the update report.
- L3. `PRIOR_STYLE_HASHES` is empty (2795) and the hash script does not cover output styles.
  One blob exists in history, so nothing is kept wrongly today. The first style change makes
  every project report "kept as yours".
- L4. A dry run prints `AGENTS.md rewritten` and `AGENTS.md` as two lines for one change.
- L5. Update does not say that `memory migrate` exists. No loss: see section 3.
- L6. A fresh clone has no `core.hooksPath` (local git config does not travel). The git hooks
  stay idle until `update` runs there. Not checked: whether `next` warns.

## 3. Upgrade rehearsals

Each clone: `update --dry-run`, `update`, `git status`, `help`, `status`, `next`,
`skills list`, `skills drift`, `memory list`, a second `update`, `memory migrate` twice. A
script hashed every file before and after.

| Project | From | Dry run wrote | Files changed | Project-owned files changed | Tickets | Second update | Hooks wired, current |
|---------|------|---------------|---------------|-----------------------------|---------|---------------|----------------------|
| orlan-codex | 23 | 0 | 22 | `.factory/project.md` created | 17 -> 17 | no-op | yes |
| atlas-platform | 26 | 0 | 10 | none | 66 -> 66 | no-op | yes |
| beyonway-surf | 27 | 0 | 9 | none | 12 -> 12 | no-op | yes |
| igrafx-trial | 28 | 0 | 7 | none | 292 -> 292 | no-op | yes |
| my-marketing | 18 | 0 | 30 | `.factory/project.md` created; AGENTS.md region (C1) | 1 -> 1 | no-op | yes |

- `project.md`: untouched where it was (atlas, beyonway, igrafx), created from the template
  where it was missing (orlan, my-marketing).
- AGENTS.md, basic projects: no heading dropped; `## Hill-climb goals` added in orlan and
  atlas. All four had a known agreement hash. The lines removed in orlan are harness lines that
  later versions reworded.
- Learned skills: kept in all, and the list is complete (orlan 11, atlas 4, igrafx 17).
  igrafx's two skills with no stamp (`demo-readiness-audit`, `parallel-opus-build`) are
  untouched.
- New skills by update: `parallel-agents` in all; `red-team-review` and
  `.claude/agents/red-team-reviewer.md` in orlan and my-marketing.
- `settings.json`: orlan and my-marketing got the `StopFailure` entry and the 60 s
  board-commit timeout. No project key was lost.
- `./factory help`, `status`, `next`, `skills list`, `skills drift`, `memory list`: exit 0 in
  all five.
- `core.hooksPath` set to `.githooks` in all five.
- Memory: update does not touch `memory.md`. `memory migrate` after the update:

| Project | Entries before | Live after | Archived | Ids lost | Ids twice | Words lost |
|---------|----------------|------------|----------|----------|-----------|------------|
| orlan | 9 | 8 | 1 | 0 | 0 | 1 ("retires", in the old index note) |
| atlas | 22 | 21 | 1 | 0 | 0 | 1 (same) |
| beyonway | 27 | 25 | 2 | 0 | 0 | 1 (same) |
| igrafx | 99 | 92 | 7 | 0 | 0 | 1 (same) |
| my-marketing | 8 | 8 | 0 | 0 | 0 | 0 |

  A second `memory migrate` says "already in the index shape" in all five.

Deviation from the brief: the first my-marketing copy had only `.factory`, `.claude`,
`AGENTS.md`, `CLAUDE.md`. Its own skills are links into `.agents/skills`, so they dangled. A
second copy added the 12 `SKILL.md` files of `.agents/skills` (not the 736 MB of assets),
`.githooks`, `.codex`, `.opencode`, `.gitignore`, `factory`, `VENDOR.md`. `credentials.md` was
not copied; a dummy one was used and stayed byte-equal. The table shows the second copy.

## 4. Release integrity now

| Check | Result |
|-------|--------|
| `cmp madhoob-harness/bin/factory.mjs .factory/cli.mjs` | equal |
| `diff -rq` source against `madhoobing-harness-ui/resources/harness` (`bin`, `templates`) | no difference |
| hash block against `generatedBlock()` | current |
| `test/template.lock` against `templateHash()` (computed, lock not rewritten) | `30 a84828d0...`, equal |
| `VERSION_NOTES` | one line for each of 2 to 30 |
| `.factory/version` | 30 |
| `git status` of this repository after the audit | clean |

Hash coverage, read-only scan of 16 projects (versions 18, 23, 26, 27, 28, 30):

- Hooks: every hook file is the current template or a known hash, except
  `.githooks/commit-msg` and `.githooks/pre-push` in Agentic-lab. Those are the project's own
  hooks (they name its own scripts), so "kept" is right.
- Agreement: 14 of 16 refresh (13 by known hash; the nested UI board because every line is
  shipped). Kept: my-marketing (6 lines) and archieve/marketing (3 lines). Both are
  hand-written learned-skill lists. Right to keep, see H2.
- `./factory`: a harness shim in all 16.
- No untouched old harness file is treated as edited.

Not covered by any hash: skills (C4), output styles (L3).

## 5. Fresh scaffold

`factory create fresh`: exit 0. File list equals the template minus the optional skills
(`judge`, `review-gates`, `unslop`), plus `.factory/cli.mjs`, `.factory/version`,
`.factory/state/source`, `tickets/blocked`, `tickets/cancelled`, `CLAUDE.md`, `factory`,
`.agents/skills` link, and `gitignore` renamed to `.gitignore`. `./factory help`, `status`,
`next` run. No skill named in `AGENTS.md` is absent. Every hook named in `settings.json`,
`.codex`, `.cursor`, `.opencode` exists. The other paths that the scaffold text names and that
are absent are examples or runtime files (`.factory/state/outbox.jsonl`, `verify-F003.md` ...).
`create` does not run `git init` and says so. After `git init` and `update`: `core.hooksPath`
is `.githooks`, the first commit tracks 64 files, none under `state/` and no credentials, and
the pre-commit hook refuses a staged `.factory/credentials.md` (exit 1). Only surprise: L1.

`init` in a repository with its own `AGENTS.md`, `CLAUDE.md`, `settings.json` and a
`.git/hooks/pre-commit` (A16): own files kept, pointer and import appended, own hook entry and
`permissions` kept, a warning names the `.git/hooks` file that stops running. A later update
refreshes `.factory/working-agreement.md` (import spelled `@project.md`) and leaves `AGENTS.md`.

## 6. Verified to work

- Dry run writes nothing (5 projects, file hashes).
- Second update is a no-op (5 projects).
- Tickets, milestones, memory, config, plans, artifacts, credentials: byte-equal after update.
- `project.md` is never changed once it exists.
- Learned skills and their list survive; a learned skill under a harness name is kept and
  reported (A12).
- Old shipped hooks and agreements of versions 18 to 28 are recognised and refreshed.
- A project's own git hooks and own `AGENTS.md` are kept.
- `settings.json`: separate project entries and other keys survive the merge.
- Memory migrate keeps every id and every word of every decision.
- CLI mirror, bundle, hash block, lock, notes and version file are in step today.

## 7. Not checked

- The full test suite (by instruction).
- Which app screens call `skills enable|disable|sync` with the embedded version 28 CLI.
- Update while an agent session runs in the project.
- A project on Windows line endings; the old (before version 14) memory shape on real data,
  because no real project still has it.
- `uninstall`.
