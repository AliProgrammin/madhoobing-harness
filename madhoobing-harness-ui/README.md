# Harness

The control surface for [madhoob-harness](https://github.com/AliProgrammin/madhoob-harness)
projects. You direct; agents build.

The harness is the product; this is a window onto it. It reads a project's `.factory/` tree
and drives every change through that project's own `./factory` CLI, so the harness stands
alone and this app adapts to it - never the other way round.

The app never writes `.factory/` itself, so deleting it leaves every project working
exactly as before.

## Install

Download `Harness-<version>-arm64.dmg`, drag it to Applications, and open it.

macOS quarantines apps from outside the App Store, so the first launch needs one command:

```
xattr -dr com.apple.quarantine /Applications/Harness.app
```

Or right-click the app and choose Open, then Open again.

## What it needs

- **[herdr](https://github.com/herdrdev/herdr)** for the agent terminal - `brew install herdr`.
  Without it every other panel still works and the dock explains what is missing.
- **node** on your PATH, for the projects' own CLIs.

The harness itself ships inside the app, so creating a project needs nothing else installed.

## Using it

**Dashboard.** Every project as a lane: its board as one bar, its agent state, and what
needs you. The count of open questions ("3 questions") opens the question page of the
project in the Review tab. It takes the accent color when the agent has no more work that
it can do with no answer. Table and one-board views sit behind the same toggle. A plan or an explanation
that an agent opens for review (Plannotator) shows in the browser panel of its project.

**A project** opens four panels and a terminal:

- **Board** - the four folders of `.factory/tickets/`. Drag a card and it shells
  `./factory ticket move`; a refusal shows rather than being worked around.
- **Artifacts** - mocks, screenshots and recordings, with approve and send-back on anything
  in review.
- **Files** - the tree, markdown editing with live preview, and viewers for images, video
  and PDF. Toggle between the harness files and everything.
- **Browser** - a real Chromium view with its console. Urls clicked in the terminal open
  here, and so does anything an agent hands over.
- **The dock** - this project's own herdr session, in a real terminal. Agents survive the
  app closing, and reattach when you come back.

`⌘K` jumps anywhere. `Esc` goes back.

## Work on a remote machine

The browser-hosted app uses the same project structure as the desktop app: `./factory`,
`.factory/`, `AGENTS.md`, skills, and host adapters. The app includes the harness template in
`resources/harness/`. The project repository must track harness files for a clone to include them.
Use `factory init` for a clone without the harness, or `factory update` for an existing installation.

Direct work with the user uses `mode: local` in `.factory/config`, on either a Mac or a remote machine.
Missing config means local mode. The selected agent account, its permissions, and deployment access
still need setup on the remote machine.

The optional Orbit bridge runs unattended work in `mode: cloud`. It requires a separate checkout,
board, and agent session. The web UI does not need the bridge or its codebase registration.

## Building it

The harness is vendored into `resources/harness/` and committed, so this repo builds on its
own. Check out
[madhoob-harness](https://github.com/AliProgrammin/madhoob-harness) beside it and
`npm run embed` refreshes that copy from source.

```
npm install
npm run dev          # the app, with hot reload
npm run check        # every check, offscreen: nothing appears on your screen
npm run web -- --projects <dir> --port 8080   # the same app in a browser, no Electron
npm run dist         # a certificate-signed .dmg in dist/
```

Mac packages require a persistent code-signing certificate in Keychain. This machine uses
its existing local `RecordBox Dev Signing` certificate. On another build machine, set
`HARNESS_SIGN_IDENTITY` to the 40-character SHA-1 fingerprint of its signing certificate.
Keep that certificate across updates. Missing certificates fail the build; ad hoc signing
is refused because it changes the identity used for macOS privacy access. This local
certificate does not provide Developer ID notarization.

`npm run check:signing` changes a copied package and checks that both builds satisfy the
same signed identity. It also rejects an unlisted ad hoc copy. Two exact historical local
build hashes remain accepted during the transition for existing herdr sessions. Do not
extend that list automatically or remove it while those sessions still use Documents.

`npm run web` asks for a password. The first visit sets it: the page asks for the setup
token the server wrote to `~/.harness-ui/setup-token`, then the password. After that every
browser signs in once, and `Sign out` in the top bar ends that session. Behind an https
proxy the cookie is marked Secure; pass `--secure-cookies` to force it.

Project files come from a second port, the content origin (`--content-port`, default the app
port + 1). Dev-server previews come from a third port, the preview origin (`--preview-port`,
default the app port + 2). Both listen on the same `--host`. Each is another origin, so a page
there cannot open the app's `/ws` or act as the app, and a dev-server page cannot read project
files. Neither origin asks for a cookie: each path starts with a token that only signed-in pages
get. Files are `/<token>/files/<project>/<path>`, and that token opens that one project. Previews
are `/<token>/preview/<port>/<path>`, under a token of their own. The server makes the tokens new
at each start. A request with no token or a wrong one gets 403. A page there loads its relative
images, CSS and scripts. Project HTML and SVG files also run in a sandbox, so they cannot read
other files with `fetch` or open `localStorage`. The content origin never serves
`.factory/credentials.md` or anything under `.git/`. No response from either origin goes into a
cache (`Cache-Control: no-store`).

On the web the Browser tab is a frame: a `http://localhost:<port>` url handed over or typed
opens as `/<token>/preview/<port>/` on the preview origin, proxied to that port, so a project's
dev server works from a phone. Only ports the app was told about are proxied, and never the
server's own three ports. The proxy drops a cookie from the dev server that names the app's
session or preview cookie. `/logout` refuses a request from a page on another origin.

The page finds both origins from the address the browser used: the same host on their ports.
Behind a proxy that gives each port its own public url, pass them:
`--content-origin https://files.example.com --preview-origin https://preview.example.com`. The
proxy must forward each url to its port with all headers, cookies, query strings and WebSockets.

`npm run check` drives the real app through Playwright's Electron runner with the window
rendered offscreen, so it can run while you work. It covers the dashboard and panels, the
herdr protocol against a live server, creating a project, the terminal, the Files editor,
and the packaged bundle.

## How it is put together

```
src/core/       the only code that touches disk, herdr, or the CLI; the desktop app and the web host both run it
  handlers.ts   the table of calls that every host answers
  factory.ts    reads .factory/, shells ./factory - never writes
  herdr.ts      the socket protocol, per-project sessions
  terminal.ts   a PTY per project running herdr
  checks.ts     runs the project's check commands for the editor's Problems panel
  files.ts      the tree and viewers, refused outside the project
src/main/       the desktop host: windows, the app browser, menus, IPC over src/core/
src/preload/    the bridge between the desktop host and the page
src/shared/     types and helpers that the page and the hosts share
src/renderer/   React, and no filesystem access at all
src/server/     the web host: one WebSocket for the calls, a second port for project files, a third for previews
resources/harness/  the harness the app creates projects with
```
