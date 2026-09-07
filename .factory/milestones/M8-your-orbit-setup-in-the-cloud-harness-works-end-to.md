---
id: M8
title: Your Orbit setup in the cloud Harness works end to end
requires: []
---

## Goal

The user's own Orbit setup in the cloud Harness works end to end, so the user can do work with it and hand the same setup to a colleague.

## Ships when

- Through https://d2s1isbdxjbrjf.cloudfront.net, signed in, the orbit project opens with its board, files, artifacts and a live session, and the session answers a prompt.
- On the runner, the orbit clone's own check command is green, the dev server answers on localhost:3000, and the Browser tab of the app shows it after http://localhost:3000 is entered in its address bar.
- An image pasted or dropped on the terminal, in the web app and in the desktop app, is saved under the project's .factory/artifacts/pasted/ and its path is typed into the prompt, and Claude Code on the runner reads an image from such a path.
- A right-click on the desktop app's terminal shows herdr's controls and nothing from the app; the viewer and the browser tab keep the app's menu.
- The runner's Orbit memory names the dev server url, the session, the database and the test command.

Proof rounds: 1
