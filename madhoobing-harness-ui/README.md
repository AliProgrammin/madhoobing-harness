# Harness

One window for all your projects and their coding agents. You say what you want, answer questions and
look at the result. The agents build.

Each project holds its own harness: the rules for agents, the work, the skills and the checks. The app
is only a window on it. A person who clones a project gets the full harness, also without this app.

## Install

1. Open `Harness-<version>-arm64.dmg` and drag Harness to Applications.
2. For the first start, right-click the app, click Open, and click Open again.

The app needs `node` and, for the terminal, [herdr](https://github.com/herdrdev/herdr)
(`brew install herdr`).

## Use it

**Home** shows what waits for you on the left, and one row for each project on the right.

**New project** makes a folder with the harness, or adds the harness to a folder that you have. A project
of the first harness (`.factory`) shows one button that moves it.

**A project** has your projects at the left, the chat with the agent in the middle, and four tools:

| Tool | What it shows |
|---|---|
| Work | The slices: one small piece of work each, as a list or a board. `Try it` shows how to see the result. |
| Files | All files, search, an editor, and a viewer for pictures, PDF, Word, Excel and web pages. |
| Changes | What changed, by list, folder, task, agent or person. Write one line and commit, or let the agent write it. |
| Browser | The page that an agent opens for you, and the page with all its questions. |

The chat part also has the terminal. The agents in it go on when you close the app.

The keys are the keys of VS Code: `Cmd+P` opens a file, `Cmd+Shift+F` searches, `Ctrl+Shift+G` opens
Changes, `Cmd+B` hides the list, and ``Ctrl+` `` opens the terminal. `?` shows all keys.

## A project on disk

```
my-shop/
  AGENTS.md            the rules for each agent
  docs/                what the product is, and what the agents remember
  .harness/
    slices/            the work, one file for each slice
    skills/            how to do the things that repeat
    setup.mjs, ...     the small programs of the harness
    state/, local/     what stays on this computer: Git does not keep it
```

## Build it

```
npm install
npm run dev                                   the app, and it follows your edits
npm run typecheck                             the types
npm run lint                                  unused code and plain mistakes, in one second
npm test                                      the unit tests
npm run check                                 the built app, as a user drives it (no window shows)
npm run check:agents                          the chat with real Claude and Codex (uses your quota)
npm run web -- --projects <dir> --port 8080   the same app in a browser, with no Electron
npm run office -- <built folder>              take a new copy of the Office editor (not in Git, optional)
npm run dist                                  a signed .dmg in dist/
```

The harness for new projects is in `resources/lean/`. `npm run embed` takes it again from the template
folder. Without that folder, the build uses the copy that is in Git.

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
browser signs in once, and `Sign out` in the Settings menu ends that session. Behind an https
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
`.harness/local/` or anything under `.git/`. No response from either origin goes into a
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

## How it is put together

```
src/core/        everything that touches the disk, Git, herdr and the agents. Both hosts use it.
  handlers.ts      the calls that each host answers
  registry.ts      the list of projects
  lean.ts          the slices, the notes and the open questions of a project
  project.ts       make, add, move and update a project
  watch.ts         tells the page when a project changes
  git.ts           the changes, the history and the commits
  plannotator.ts   opens a page of Interrogator, and brings the answers back
  t3.ts            T3 Code as the chat; acp.ts and codex.ts are the chat of the app
  herdr.ts, terminal.ts   the terminal of each project
src/main/        the desktop host: windows, menus, the browser part
src/server/      the web host: one socket, a port for files and a port for previews
src/shared/      types and small helpers for both sides
src/renderer/    the page, in React. It never touches the disk.
scripts/         the checks and the build steps
```
