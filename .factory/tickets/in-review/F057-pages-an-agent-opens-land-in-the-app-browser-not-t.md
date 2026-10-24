---
id: F057
title: Pages an agent opens land in the app browser, not the default browser
milestone: 
blocked-by: []
waiting-on:
owner: agent
---

## Goal

A page that an agent opens from a Harness terminal shows in the app browser, also when the agent runs `open` and skips the hand-off file (D131).

## Done when

- [x] In a terminal the app starts, `open <url>` and `open <file.html>` write the url to `.factory/state/browser.url` and do not start the default browser. Proved in a real herdr pane (login zsh). Brave history had no entry for the test urls.
- [x] A tool that reads `BROWSER` (Python `webbrowser`) does the same. Proved in the same herdr pane.
- [x] Every other `open` call (`open -a Finder .`, folders, other files), and `open` outside a project, goes to `/usr/bin/open` unchanged. Proved by test/opener.test.ts.
- [x] The wrapper stays first on PATH after macOS `path_helper` and a user `.zshrc` that puts `/usr/bin` first, for an interactive login shell and for `zsh -lc` (the way Codex runs commands). The user's own zsh files still run, and the history file stays in the user's home. Proved by test/opener.test.ts.
- [ ] Live in the installed desktop app. Not live yet: needs an app build and install, and the user said not to install now.

## Notes

Cause, from the orlan-claude session of 2026-10-24: the agent ran `open .factory/artifacts/design/review-redesign.html` (12:49) and `open "http://127.0.0.1:4387/session/..."` (12:50). Lavish itself obeyed `LAVISH_AXI_NO_OPEN=1`. macOS `open` sends a page to the default browser.

How: the app writes `<userData>/shell/bin/open` and zsh startup files in `<userData>/shell/zsh`. Each pane gets `ZDOTDIR` to that folder, `BROWSER`, `HARNESS_BIN` and `HARNESS_PROJECT_ROOT`. Each zsh file runs the user's file of the same name, then puts the wrapper folder first. This is the same method as the VS Code terminal.

Limits: a herdr session or agent that is already running keeps its old env. The fix reaches a session after it starts again with the new app. Inside a pane, `$ZDOTDIR` names the app folder; the user's files run from `HARNESS_USER_ZDOTDIR`.

The browser skill is unchanged: the hand-off file stays the rule, and outside the app `open` still goes to the default browser.

Checks: `nice npx vitest run --poolOptions.forks.maxForks=4 --poolOptions.forks.minForks=1` (madhoobing-harness-ui) 167/167, `nice npm run typecheck` exit 0.

## Checks

- 2026-10-24 green: nice npx vitest run --poolOptions.forks.maxForks=4 --poolOptions.forks.minForks=1 (madhoobing-harness-ui) 167/167, nice npm run typecheck (madhoobing-harness-ui)

## Commits

- 85b74e6 F057 Pages an agent opens from a Harness terminal land in the app browser
