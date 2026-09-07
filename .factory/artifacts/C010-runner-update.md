# C010 - the cloud harness update, 2026-09-07

Runner: EC2 i-0818afbc262c8dc99, commands sent over SSM as ubuntu.

Before: checkout at b74770d (2026-09-04). Four edited files: cloud-guard.mjs, bridge.mjs and orbit.mjs matched main by sha256, README was behind main. Five untracked bridge files matched main by sha256. Projects ran harness 10 (factory-todo) and 11 (the rest).

Steps and results:

- Mac: `git push origin main` - b74770d..7e31bd2.
- Runner: the matching copies removed, `git merge --ff-only origin/main` - checkout at 7e31bd2.
- `npm ci` in madhoobing-harness-ui - added 603 packages, exit 0. `npm run build:web` - built, out/web/favicon.png present.
- `sudo systemctl restart harness-ui` - active. `systemctl daemon-reload` after a unit-file warning - active.
- `factory update` in factory-todo, madhoobdev, orbit, todolist - all report version 14. `memory migrate` in each - 0 entries, the old text was the 66-word template, the Try it yourself section stays.
- orbit and madhoobdev: the update appended harness lines to the tracked .gitignore and added .codex/ and .opencode/. The .gitignore was restored with `git checkout` and both folders were added to .git/info/exclude, so both repositories are clean again.
- factory-todo and todolist track their harness files in git: the refreshed files sit uncommitted there for their sessions to commit.
- tmux sessions before and after: madhoobdev, madhoobdev-preview, orbit, todo. Services after: harness-ui, factory-bridge, herdr-server, factory-ttyd, factory-evidence-browser all active.
- From the Mac through CloudFront: GET /favicon.png 200 image/png, GET /login carries the icon link and the title "Sign in - Harness".

The service restart signs every browser session out: the user signs in again with the existing password.
