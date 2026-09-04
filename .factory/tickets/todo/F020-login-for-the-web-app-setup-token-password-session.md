---
id: F020
title: Login for the web app: setup token, password, session cookie
milestone: 
blocked-by: []
waiting-on:
owner: agent
milestone: M5
risk: high
blocked-by: [F019]
---

## Goal

The web app refuses everyone without a session. The first visitor sets the password with a
setup token that only the VM's owner can read. Nothing else is asked of the user.

## Done when

- [ ] On first start with no password set, the server writes a random setup token to
      `~/.harness-ui/setup-token` (mode 600) and every route except `/setup` answers 401 or
      redirects there. `/setup` takes the token and a new password, stores a scrypt or argon2
      hash under `~/.harness-ui/`, deletes the token.
- [ ] `/login` takes the password and sets a session cookie: HttpOnly, Secure when behind https,
      SameSite=Lax, random 32-byte id, server-side session store with expiry. The WebSocket
      upgrade requires the same cookie. Logout exists.
- [ ] Five failed logins from one address in ten minutes are refused for ten minutes. Proved by
      a test.
- [ ] Every HTTP route and the WebSocket are tested unauthenticated and answer 401 or 403; the
      `/files` route cannot leave the projects dir (`..`, symlinks) - proved by tests.
- [ ] The `security-check` skill's seven checks are run against the server and their result is
      written into this ticket.
