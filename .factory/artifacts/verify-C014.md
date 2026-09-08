# Closed project panels

## Review

Source Control and the Try it yourself and credentials box use a closed initial state.
Changing the project resets both states to closed. Old saved Source Control visibility is ignored.
The existing toggle buttons and close buttons still change the states.
The shared Workspace component provides the same behavior on desktop and web.
No credential files or values changed. The terminal workspace fix remains in the build.

## Checks

- npm run build: exit 0.
- npm run typecheck: exit 0.
- node scripts/handy-check.mjs: exit 0, 18/18. The panel starts closed, opens through its toggle, and closes when the project reopens.
- node scripts/source-control-check.mjs: exit 0, 16 checks. An old saved open state is ignored. The toggle and close controls work.
- node scripts/source-control-check.mjs --web: exit 0, 16 checks.
- npm test: exit 0, 87/87.
- git diff --check: exit 0.

The full app suite ran for the terminal fix in this session. Its separate update-dialog failure remains recorded under M000.

## Installation

The Mac package build, signing check, and package check exited 0. All 14 package checks passed.
The installed app passed strict signature verification. Its archive matches the build: b7efd039d803ada467b45c2573527cf81a3002379f3030460926275fd03148d4.
The previous app remains at /Users/alihussain/Library/Caches/Harness-C014-x9W3YI/Previous-installed.app.
The installed Agentic-lab view reports both optional panel toggles as 0 and shows neither panel. Its two project terminal panes remain present, including the user's Codex pane.
