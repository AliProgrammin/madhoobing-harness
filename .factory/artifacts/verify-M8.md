# Blind verification - M8

Date: 2026-09-07, 16:28-16:45 UTC. Verifier: a separate agent that did not see how the work was built.
Runner: EC2 i-0818afbc262c8dc99 (scripts ran as ubuntu over SSM). Desktop app: the Mac checkout at
madhoobing-harness-ui, built with `npx electron-vite build`, driven by Playwright `_electron`.

Result: 4 of 5 lines pass. Line 1 fails on its "live session" part.

## Line 1 - CloudFront: board, files, artifacts, live session, session answers a prompt

PASS for board, files and artifacts. FAIL for the live session.

- `curl -sI https://d2s1isbdxjbrjf.cloudfront.net` -> `HTTP/2 302`, `location: /login`. `GET /login` -> the Harness sign-in page (`<title>Sign in - Harness</title>`). The live password is the user's, so I signed in to a scratch copy of the same code on the runner: `HARNESS_USER_DATA=<tmp> node out/server/index.mjs --projects /home/ubuntu/projects --port 8099 --host 127.0.0.1`, `POST /setup` with the token -> `302 /` with `Set-Cookie: harness_session=...`. `GET /` with the cookie -> 200. Without the cookie -> 302 to /login; a `/ws` upgrade without the cookie -> 401.
- Over `/ws` (JSON `{id, channel, args}`): `projects:list` shows orbit as id `385e68aadd`, path `/home/ubuntu/projects/orbit`. `project:state` -> `board {"todo":1,"prog":0,"review":0,"done":4}`, 5 tickets (C002 done and others), milestone M000, `next.action: stop` (C003 waits on the user). `files:tree` -> 48 top entries. `files:artifacts` -> 43 files, the first `.factory/artifacts/pasted/2026-09-07-1.png`.
- `terminal:open(385e68aadd, 110, 40)` -> `{"herdr":true}` and the terminal streamed herdr's screen. But `herdr:panes` for orbit -> `[]` and `state.agent` -> `"unknown"`. Before this check `herdr --session orbit status server` said `status: not running`; the open started a fresh herdr session whose one pane is a bash shell in /home/ubuntu/projects/orbit. No agent runs in it. The Claude Code session that answers prompts is the tmux session `orbit`, which the orbit project's terminal in the app does not show.
- Why the app's session is gone: `/home/ubuntu/.config/herdr/sessions/orbit/herdr-server.log` shows `agent changed pane=1 agent=Some(Claude)` at 15:21:31 and `server shutdown initiated` at 16:02:48.985; the journal shows `Stopping harness-ui.service` at 16:02:48 (a `systemctl restart harness-ui`). `systemctl show harness-ui -p KillMode` -> `KillMode=control-group`. A restart of the web service kills every herdr session the web app started, with the agents in them. The service restarted again at 16:23:57.
- The session did answer a prompt, but only in tmux `orbit`: see line 3.
- After the check I stopped the herdr `orbit` session server I had started (`herdr --session orbit server stop` -> `status: not running`), because it was not running before.

## Line 2 - orbit check green, dev server on 3000, Browser tab shows it

PASS.

- I did not run the check. I read `/tmp/orbit-ci.log` on the runner (dated Sep 7 16:22 UTC, 388 lines). It is a run of `npm run ci` = typecheck, lint, actions:check, test:coverage, build. Lint: `5 problems (0 errors, 5 warnings)`. `Action registry OK - 69 actions, 0 warning(s)`. Vitest: `Test Files 32 passed (32)`, `Tests 370 passed (370)`. `next build` ends with the full route table. The log has no exit-code line; the two `Error:` lines in it (`connection refused`, `SMTP down`) are inside tests that passed.
- `curl http://localhost:3000` on the runner -> `307` to `/login?redirect=%2F`; `curl http://localhost:3000/api/health` -> `{"status":"ok"} 200`. `ss -ltnp` shows `next-server` on `*:3000` (pid 694688, `next dev` in tmux `orbit-preview`).
- No headless browser exists on the runner, so I used the web app's own Browser-tab path over the socket: `preview:navigate("http://localhost:3000")` -> pushes `preview:url "/preview/3000/"`; before that call `GET /preview/3000/` -> 403, after it -> 307 to `/preview/3000/login?redirect=%2F`; `GET /preview/3000/login` -> 200, 28088 bytes, `<title>Orbit1</title>`; `GET /preview/3000/api/health` -> `{"status":"ok"} 200`.

## Line 3 - image paste or drop, saved under .factory/artifacts/pasted/, path typed, Claude reads it

PASS.

- Web app (runner, scratch server, channel `files:pasteImage`): a 16x16 PNG data URL -> `/home/ubuntu/projects/orbit/.factory/artifacts/pasted/2026-09-07-2.png`; on disk `81 B, PNG image data, 16 x 16`. A `data:text/plain` URL -> error `That is not an image the terminal can take: png, jpeg, gif or webp.` `terminal:write(id, path + " ")` -> the path appeared in the terminal stream (`path present in output: true`).
- Desktop app (Mac, Playwright): on `.term-host` I dispatched a `paste` ClipboardEvent and a `drop` DragEvent, each with a 12x12 PNG File in a DataTransfer. Files: `.factory/artifacts/pasted/2026-09-07-1.png 78B` and `2026-09-07-2.png 78B`, both with the PNG header `89504e470d0a1a0a`. The terminal screen text (herdr pane, after the shell prompt) shows both full paths, each followed by a space.
- Claude Code on the runner (tmux `orbit`, window 0): the prompt for `pasted/2026-09-07-1.png` answered `A small pixel-art icon of a purple octopus with large white eyes ...` (done 4:28 PM). I sent one prompt for `pasted/2026-09-07-2.png`: `Read 1 file` then `A tiny image of the Russian flag: three horizontal bands ...` (done 4:36 PM). My image was a blue top half over a red bottom half; the file was read from the path.
- Cleanup: I removed my `2026-09-07-2.png` from the orbit project on the runner. `2026-09-07-1.png` (64x64, made before my check) stays.

## Line 4 - right-click on the desktop terminal shows herdr's controls only

PASS.

- Counter installed with `app.evaluate`: a `context-menu` listener on every webContents, and `Menu.prototype.popup` replaced by a counter.
- Right-click at the centre of `.term-host` -> `events 0, popups 0`. The terminal text then showed herdr's own menu: `Rename pane, Split right, Split down, Zoom, Close pane`.
- Right-click on the board panel -> `events 1, popups 1`. In the Files viewer -> `events 2, popups 2`. On the Browser tab's address bar -> `events 3, popups 3`. A right-click sent into the embedded browser view (loaded with `http://127.0.0.1:4899/`) -> `popups 4`. Every surface but the terminal gets the app's menu.

## Line 5 - Orbit memory names the dev server url, the session, the database, the test command

PASS.

- `/home/ubuntu/projects/orbit/.factory/memory.md`, section `# Try it yourself`: `Local app: http://localhost:3000`; `Orbit's dev server runs in tmux orbit-preview (npm run dev, http://localhost:3000)`; `the Postgres 16 container factory-postgres on localhost:5432 (orbit, orbit_test)`; `The full check is npm run ci`; and the pasted-image path rule. `docker ps` confirms `factory-postgres postgres:16 Up 2 days 127.0.0.1:5432`.
- Note: the session it names is the dev server's tmux session. It does not name the agent's own session (tmux `orbit`).

## Other things seen

1. Agent sessions die on a web-service restart. `harness-ui.service` has no `KillMode` line, so systemd's default `control-group` kills the herdr session servers the web app spawns. Evidence: herdr `orbit` server shutdown at 16:02:48.985 in step with `Stopping harness-ui.service` at 16:02:48; the Claude agent in that herdr pane ended with it. Any future restart of the service repeats this.
2. The orbit project in the app cannot see the tmux `orbit` Claude session: `herdr:panes` -> `[]`, `state.agent` -> `unknown`. That session is only reachable through tmux (or through the `factory-todo` herdr server, whose panes hold `tmux attach -t orbit`).
3. `/tmp/orbit-ci.log` has no exit status line, so "green" rests on the passing counts and the finished build output, not on an exit 0.
4. The Claude Code session in tmux `orbit` shows `Update installed - Restart to apply`.
5. On the Mac, the desktop check was clean on a fresh herdr session. In an earlier attempt, a herdr pane menu left open from one attach stayed open in the next attach; that is herdr's behaviour, not the app's.

## What I changed and restored

- Runner: a scratch web server on 127.0.0.1:8099 with its own user-data folder under /tmp (stopped, removed); probe scripts under /tmp and under the UI folder's node_modules (removed); my pasted `2026-09-07-2.png` in the orbit project (removed); a herdr `orbit` session server that the app's terminal started (stopped; it was not running before). `/tmp/runner-cmd.sh` is the runner script's own file. The live service stayed active (`systemctl is-active` -> `active`, `/login` -> 200).
- Mac: build output under `out/` only; a scratch project and user-data folder in the session scratchpad; herdr session `verifyproj` (stopped). The repository has no change from this verification except this file.
