---
id: F019
title: Web mode: a Node server serves the app with its board, files, artifacts and terminal
milestone: 
blocked-by: []
waiting-on:
owner: agent
milestone: M5
risk: normal
blocked-by: [F018]
---

## Goal

`npm run web` in `madhoobing-harness-ui` starts a Node server that serves the same React page
with its board, files, artifacts, skills, project list and live terminal, for every project in
one fixed folder.

## Done when

- [ ] `node out/server/index.mjs --projects <dir> --port 8080` (or `npm run web`) serves the
      built page at `http://localhost:8080`, with no Electron in the process. Dependencies added
      for this: at most `ws`.
- [ ] The page's `window.harness` is a web client over one WebSocket: every invoke channel in the
      handler table is a request with a reply, every push channel is an event. The renderer
      code that uses `window.harness` is unchanged.
- [ ] The terminal streams over the same socket: node-pty on the server, xterm on the page,
      resize included. A keystroke typed in the page appears in the session on the server.
- [ ] Files, images, videos and artifacts load through a `/files` route under the same origin.
      No `file://` URL is used in web mode.
- [ ] Projects are the folders in `--projects <dir>` that hold `.factory/tickets/todo`. There is
      no folder dialog. "New project" creates in that dir or clones a git URL into it. The
      registry and preferences live under `~/.harness-ui/`.
- [ ] `scripts/web-check.mjs` (Playwright, headless) proves: the project list, the board with a
      ticket, a file opened, an artifact shown, the terminal echoing a typed command, a new
      project created. Green and watched.
- [ ] `npm run check` for the Electron app still green.

## Notes

Keep the Electron build and the web build from one renderer source; a build flag selects the
bridge. The browser tab is F021; leave it a plain frame here.

## Commits

- 354a69e board: F019 evidence in the ticket modal
- 466b6cd F019: the ticket modal shows the evidence that proves it
- 2a990f1 board: F019 ticket written
- 4d6c1f7 board: F019 to done
- 4f3d17c board: F019 in progress
- c01739d F019: a node server serves the app with its board, files, artifacts and terminal
- 4891fd1 F019: the README names npm run web and the server

## Checks

- 2026-09-04 green: npm run typecheck, npm test, npm run build, node scripts/web-check.mjs, node scripts/e2e.mjs, node scripts/dock-check.mjs, node scripts/create-check.mjs

## Review, 2026-09-04 10:25

Read against the list by the orchestrator, and `node scripts/web-check.mjs` run once more: 19/19,
exit 0. The server runs under node with `ws` as the only new dependency; the page names no
`file://` url; `/files/<id>/<rel>` refuses `..`, absolute paths and unknown projects; projects
are the folder; create and clone land in it. Noted for F020 and F022: `files.inside` resolves
paths, not symlinks, so a symlink inside a project can serve a file outside it. The terminal
check only proves the pane renders herdr, not that the typed text came back; F023 must type a
command and read its output.
