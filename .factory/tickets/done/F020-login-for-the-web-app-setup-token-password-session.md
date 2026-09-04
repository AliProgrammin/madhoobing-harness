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

## Checks

- 2026-09-04 green: npm run typecheck, npm test, node scripts/web-check.mjs, node scripts/e2e.mjs, npm run build
- 2026-09-04 green: npm run typecheck, npm test (9 files, 44 tests, files.test.ts new)
- 2026-09-04 green: npm run build:web, node scripts/web-check.mjs (67/67, --trust-proxy, origin check), npm test (44)

## Security check

Run on 2026-09-04 with the `security-check` skill against `madhoobing-harness-ui/src/server`.

1. Authorization on every read and write - one user, one password: the session is the
   ownership. `serve` (`src/server/index.ts:381`) answers nothing but `/setup`, `/login` and
   `/logout` without `signedIn` (`:270`), and `server.on('upgrade')` (`:426`) refuses the
   socket with 401 before `ws` sees it, so every one of the 54 channels sits behind the same
   cookie. Ids that arrive: a project id on `/files/<id>/<path>` and on every channel, looked
   up in the registry, which lists only the folders under `--projects`; a path, refused
   outside its project by `files.inside` (`src/core/files.ts:17`) and, on the web, by
   `realInside` (`:108`) which also refuses a symlink that leaves it. Closed.
2. The client is a claim - the setup token is compared with `timingSafeEqual` against the
   file (`auth.ts:74`), the password against the scrypt hash (`auth.ts:28`), a new password
   must be 8 characters or more (`:258`), a form body is capped at 16 KB and must be
   urlencoded (`:295`), and a session id is a lookup in memory, never decoded. The page's
   theme is the only thing the browser decides for itself. Closed.
3. Rate limiting - `/login` and `/setup` share one `RateLimit(5, 10 min, 10 min)` per
   address (`:257`), and the lock holds for the right password too, proved by
   `scripts/web-check.mjs`. The address is the last entry of `x-forwarded-for`, the one
   the proxy appended, else the socket's own (`:282`). Behind the session, `projects:create`
   and `projects:init` run `npm install` and `git clone` with no limit: deliberately open,
   the one user asked for them. Left open by design: a visitor who reaches the server
   directly and not through the proxy can pick the address the limit counts against;
   F022 must bind the server to the proxy alone.
4. Dependencies - `package-lock.json` is committed. The runtime tree is four packages:
   chokidar, gray-matter, node-pty, ws (`npm ls --omit=dev`). No CI workflow exists in this
   repository, so no audit runs anywhere. `npm audit` did not reach the registry from this
   machine inside two minutes, twice, so its result is unknown today. Gap: a CI audit.
5. Seeing it happen - an unexpected error is a 500 and one `console.error` line (`:417`);
   a wrong password or token is one `console.log` line with the address, and says when the
   address is locked (`:364`). All of it goes to the process's stdout, so on the VM it is
   whatever runs the server that keeps it: F022 must give it a journal and a person who
   reads it. No tracker, no alert. Gap.
6. Secrets - the setup token and the password hash live under `~/.harness-ui/`, mode 600,
   never in the repository; the token is deleted once used; nothing is logged but the
   address of a failure. No `VITE_` or `import.meta.env` value in `src`. `.env` is ignored.
   The only `credentials.md` tracked is the empty template in `resources/harness`. Closed.
7. Backups - nothing on the VM is backed up: the projects folder, `~/.harness-ui/password`
   and the registry. Losing the password file means a restart with a new setup token,
   which is the recovery path and needs no backup; losing the projects folder loses the
   work. Gap, and F022's to close: name what is backed up, where, and a restore date.

Fixes worth a ticket, in the order an attacker would meet them: bind the server to the
proxy alone and give its stdout a journal (F022); a CI audit of the four runtime packages;
a backup of `/home/ubuntu/projects` with a rehearsed restore.

## Commits

- 65fbc3c board: F019 done, F020 in progress
- fe25ce2 F020: the web server asks for a password, set once with a setup token
- 45ab1d7 F020: a failed sign-in is one log line, and the seven security checks are in the ticket
- 7d28f10 board: F020 in review, F021 in progress
- 4f36e11 F020: read and write refuse a symlink that leaves the project, dangling links included
- f4929e8 board: F020 verification recorded
- c530610 board: F020 checks
- ce1f76b F020: x-forwarded-for trusted only with --trust-proxy, the socket upgrade checks Origin, the setup page names no path

## Blind verification, 2026-09-04 11:20

`.factory/artifacts/verify-F020.md`. Three lines PASS, one FAIL: `files:write` over a signed-in
socket followed a symlink out of the projects dir. Fixed the same hour in `src/core/files.ts`:
`read` and `write` resolve the deepest existing ancestor with `realpath` before the check, and a
link with no target is refused. `test/files.test.ts` proves the link, the linked folder, the
dangling link, `..` and an absolute path. Still to fix here, once F021 lands in
`src/server/index.ts`: trust `x-forwarded-for` only behind a flag (`--trust-proxy`), check the
`Origin` header on the WebSocket upgrade against the `Host`, and stop `/setup` showing the user
data path to anonymous visitors.

## Evidence

- 2026-09-04 .factory/artifacts/verify-F020-app.png (local only)
- 2026-09-04 .factory/artifacts/verify-F020-curl.log (local only)
- 2026-09-04 .factory/artifacts/verify-F020-login.png (local only)
- 2026-09-04 .factory/artifacts/verify-F020-playwright.log (local only)
- 2026-09-04 .factory/artifacts/verify-F020-server.log (local only)
- 2026-09-04 .factory/artifacts/verify-F020-vitest.log (local only)
- 2026-09-04 .factory/artifacts/verify-F020-ws.log (local only)
- 2026-09-04 .factory/artifacts/verify-F020.md
