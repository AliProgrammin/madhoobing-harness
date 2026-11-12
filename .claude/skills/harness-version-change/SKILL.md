---
name: harness-version-change
description: Change a shipped harness file - the CLI, a hook, a template skill or the agreement - and keep the hashes, the mirrors, the template lock and the tests in step.
scope: project
learned-from: F059, F060, F061, F064, F067, F069, B056
menu: change a shipped harness file and keep hashes, mirrors and the template lock in step
---

# Harness version change

A change to a file that the harness ships needs a new version. One command makes the release:

```
node madhoob-harness/scripts/release.mjs <version> "<what this version brings>"
```

It sets `VERSION` and the `VERSION_NOTES` line, writes the shipped hashes, the template lock and
`test/release.lock`, runs `factory update` on this repo (CLI mirror, hooks, agreement, skills,
subagents, `.factory/version`) and copies the app bundle. It prints each step. Then it runs the
check. A second run of the same release changes nothing.

1. Change the shipped file in `madhoob-harness/`. Do not edit a mirror in this repo.
2. Run the release command with the next version. A committed version does not change: a later
   edit needs the next version.
3. Run `node madhoob-harness/scripts/release.mjs --check`. It writes nothing and exits 1 with one
   line for each stale part. `npm test` and the pre-push hook run it too.
4. Run `nice npm test` at the root through `./factory verify run --heavy`.
5. Commit the release before a project or the app gets it. The hash script reads git history.

The command does not update `madhoobing-harness-ui/AGENTS.md` or the installed app.

Known traps:

- The agreement has a byte limit in `test/agreement.test.mjs`. Raise it only by the size of an
  approved rule, and name the ticket in the comment.
- The simple-english lint runs on the agreement. A procedural sentence has 20 words at most.
- A session hook can write a heartbeat file into
  `madhoob-harness/templates/basic/.factory/state/heartbeat/`. Then the check fails. Delete only
  that file.
- A word in the `keywords:` line of a skill can also be in a shipped hook, for example "judge" in
  "judged". Then `skills drift` reports the skill in every project. Use specific phrases.
- No shipped file names a model (D109). An example file name such as `claude-1.json` counts.
