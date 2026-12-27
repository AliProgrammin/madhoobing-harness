---
name: project-release
description: Put a new version of the Harness app or of Interrogator live on this Mac, with a way back. Use after the checks of a change pass and the user said that the installed app or tool may change.
---

# Put a new version live

Build and check at any time. Replace what the user works with only when the user said so for this work.

## The app

In `madhoobing-harness-ui`:

1. `npm run typecheck`, `npm test`, `npm run check`, and `npm run check:agents` when the chat changed (it uses the quota of the user).
2. Raise `version` in `package.json` and `package-lock.json`, and commit.
3. When the Office editor changed, build it in its own repository and run `npm run office -- <its built folder>`. Git does not keep that copy, so a clone without it makes an app that only shows Office files.
4. `npm run dist` builds, signs and starts the packed app one time.
5. `node scripts/install-app.mjs --check` shows what works in the installed app now. Without `--check` it waits until no chat works, keeps the old app in `dist/backup/<version>`, installs and opens the new one. When the user says "now", add `--now`: it stops the working agents and names their projects. First look that none of them is in the middle of a deploy or a migration.

To go back: quit Harness, then `ditto` the app from `dist/backup/<version>` to `/Applications/Harness.app`.

The terminal sessions live in herdr and each review page has its own process, so an install does not end them. The script still waits for a page that an old harness opened from the app, when it holds words that are not sent. An agent that only waits for a review page does not hold the install. Its chat stops, so the user writes "continue" there after they answer. Never stop a herdr server for an install.

## Interrogator

The work folder is `plannotator/`. The user's copy is a built folder in `~/.local/share`, and `~/.local/bin/interrogator` starts it.

1. Commit in `plannotator/` with its tests green.
2. Make a **new** folder: `git -C plannotator worktree add ~/.local/share/interrogator-<n> <commit>`. In it run `bun install`, `bun run build:review`, then `bun run build:hook`. The hook build takes the page of the review build, so the order matters.
3. Start one plan from the new folder with `INTERROGATOR_BROWSER=none`, and look at a picture of the page.
4. Point `~/.local/bin/interrogator` to the new folder, and change the version number in it.
5. Remove the older folder only when no page runs from it. An open page reads its files from there, and a page without its files loses the answers.
