---
id: F021
title: The browser tab in web mode: a frame with a URL bar and a proxy for project ports
milestone: 
blocked-by: []
waiting-on:
owner: agent
milestone: M5
risk: normal
blocked-by: [F019]
---

## Goal

The Browser tab works in web mode: a frame with a URL bar, and a project's own dev server on the
VM is reachable through the app's origin, so it works from a phone too.

## Done when

- [ ] The Browser tab in web mode shows a URL bar and an iframe. Navigate, reload and back work.
- [ ] A URL of the form `http://localhost:<port>/...` is rewritten to `/preview/<port>/...` on
      the app's origin, and the server proxies it (HTTP and WebSocket) to that port on the VM.
      Only ports that a running project owns are proxied, never an arbitrary one, and only for a
      signed-in session.
- [ ] `scripts/web-check.mjs` gains a case: start a tiny http server on a port, open it in the
      Browser tab through the proxy, see its text.
- [ ] The Electron app's Browser tab is unchanged.

## The proxy rule

- The app learns a port when it is told one: a handoff `browser.url` from a project in the
  folder, or a `localhost` url the signed-in user types in the bar (`preview:navigate`).
  `http://localhost:<port>/x` and `http://127.0.0.1:<port>/x` become `/preview/<port>/x`.
  The set of told ports lives in memory and empties on restart, like sessions.
- `/preview/<port>/x` proxies to `127.0.0.1:<port>/x`, HTTP and WebSocket. A port not in the
  set answers 403. A told port with nothing listening answers 502. No session answers 401.
- Root-relative assets: every response from `/preview/<port>/` sets the cookie
  `harness_preview=<port>` (HttpOnly, SameSite=Lax, Secure over https). A request outside the
  app's own routes goes to the port the cookie names, while that port is still told. The app's
  own routes win: a built file, `/files`, `/ws`, `/login`, `/setup`, `/logout`, and the page at
  `/` - except when a frame asks for `/` (`Sec-Fetch-Dest: iframe`), which is the project's home.
- A `Location` header from the port that is root-relative, or points at localhost, is rewritten
  under `/preview/<port>`. The upstream sees `Host: localhost:<port>` and, when present,
  `Origin: http://localhost:<port>`; the session and port cookies are stripped before forwarding.
- Limits: one port at a time per browser (one cookie). A project asset whose path is also a
  built file of the app (`/assets/index-*.js`, `/web.html`) is served by the app. A page on
  another origin in the frame is a black box: the bar cannot follow its links, and Reload loads
  its last known url. The console and Devtools stay empty in web mode, as before.

## Checks

- 2026-09-04 green: npm run typecheck, npm test, node scripts/web-check.mjs, node scripts/e2e.mjs
- 2026-09-04 green: node scripts/web-check.mjs (67/67 after the F020 hardening, run by the orchestrator)

## Review, 2026-09-04 12:05

Read against the list by the orchestrator. The URL bar with navigate, reload and back is web
only; localhost urls become `/preview/<port>/...`; a port is proxied only after a handoff or a
typed navigate named it; 403 for another port, 502 for nothing listening, 401 without a session;
the proof starts its own http and ws server and reads its text and a root-relative asset through
the frame. `node scripts/web-check.mjs` 67/67 after the F020 hardening. Left as the agent noted:
one port per browser at a time, the bar shows the proxied form of the url.

## Commits

- 7d28f10 board: F020 in review, F021 in progress
- 4fb5524 F021: the web Browser tab is a frame with a bar, and localhost ports are proxied under /preview
