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
