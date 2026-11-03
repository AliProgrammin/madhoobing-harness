---
name: harness-version-change
description: Change a shipped harness file - the CLI, a hook, a template skill or the agreement - and keep the hashes, the mirrors, the template lock and the tests in step.
scope: project
learned-from: F059, F060, F061, F064, F067, F069, B056
menu: change a shipped harness file and keep hashes, mirrors and the template lock in step
---

# Harness version change

A change to a file that the harness ships breaks tests in four quiet ways. Do these steps after
each change, in this order.

1. **Version.** A changed template needs a higher `VERSION` in `madhoob-harness/bin/factory.mjs`
   and one `VERSION_NOTES` line. If the current version has not shipped to a project yet, extend
   its note. Do not add a version.
2. **Hashes.** After a change to a hook, the agreement or a shipped agent, run
   `node madhoob-harness/scripts/shipped-hashes.mjs`.
3. **Mirrors.** Copy `madhoob-harness/bin/factory.mjs` to `.factory/cli.mjs` and check with
   `cmp`. Copy a changed template skill to `.claude/skills/` of this repo. Put each agreement edit
   into `AGENTS.md`, `madhoobing-harness-ui/AGENTS.md` and the template `AGENTS.md`.
4. **Lock.** Run `node test/template-lock.mjs` inside `madhoob-harness`. It always rewrites
   `test/template.lock`, also with `--check`.
5. **Tests.** Run `nice npm test` at the root. Do not run it under `verify run --heavy` from a
   CLI older than version 27: a nested heavy check waits for its parent there.

Known traps:

- The agreement has a byte limit in `test/agreement.test.mjs`. Raise it only by the size of an
  approved rule, and name the ticket in the comment.
- The simple-english lint runs on the agreement. A procedural sentence has 20 words at most.
- A session hook can write a heartbeat file into
  `madhoob-harness/templates/basic/.factory/state/heartbeat/`. Then the version test fails.
  Delete only that file.
- A word in the `keywords:` line of a skill can also be in a shipped hook, for example "judge" in
  "judged". Then `skills drift` reports the skill in every project. Use specific phrases.
- No shipped file names a model (D109). An example file name such as `claude-1.json` counts.

Then use the `app-harness-bundle` skill to copy the version into the app.
