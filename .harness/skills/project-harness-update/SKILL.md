---
name: project-harness-update
description: Change the harness itself and give the change to every project and to the app. Use when a rule, a hook, a shipped skill or the installer must change, or when projects have an older harness.
---

# Change the harness and give it to every project

The source is the template folder, `~/Documents/Harness Studies/Harness-Features`, with its own Git. The copy in `madhoobing-harness-ui/resources/lean` and the files in each project come from it. Change only the source.

1. Reproduce the fault in the template. Add a test to `.harness/test/harness.test.mjs` that fails first.
2. Change the shipped file, and only as much as the fault needs. A rule in `AGENTS.md` loads in every session, so prefer a hook or a test to more text.
3. Run `node --test .harness/test/harness.test.mjs` in the template and commit there.
4. Try the update on a clone, then run it for real:

   ```
   python3 .harness/skills/project-harness-update/update.py --try agentic-ctrl
   SUBJECT="what changed, in one line" python3 .harness/skills/project-harness-update/update.py
   ```

   It takes every project beside this one and every project in the list of the app, also while an agent works there. It proves that slices, documents, private files, own skills and own rules stay the same, runs the harness test, and commits only the harness files. A project with `NOT COMMITTED` needs a look: read what was already changed there before you commit.
5. When `.codex/hooks.json` changed, run `env -u CODEX_HOME node scripts/trust-codex-hooks.mjs --yes` in `madhoobing-harness-ui`. The user allowed it for the projects in the list of the app. Each other project needs a new yes.
6. Run `npm run embed` in `madhoobing-harness-ui`, run `npm test`, and commit the copy.

A newer version of the design skill: `impeccable.py` in this folder brings the text of its maker into the template, and its first lines show the steps. Try one build in a fresh project before all projects get it.

Done: the script prints no `NOT COMMITTED` and no `ERROR`, and `npm run embed` leaves `git status` clean. The installed app gets the copy with the next `project-release`.
