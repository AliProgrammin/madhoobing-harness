# Blind verification - B033 and B034

Date: 2026-10-01. Method: drive the built software only. No tickets, git log, or diffs read.

Setup: `npm run build:web`, then `HARNESS_USER_DATA=<scratch>/ud node out/server/index.mjs --projects <scratch>/projects --port 18733` on 127.0.0.1. Setup token used, password set, session cookie kept. Headless Chromium via `playwright-cli`. A beacon listener on 127.0.0.1:18799 got results from sandboxed pages, because Playwright cannot evaluate in a sandboxed SVG document (it hangs). All servers, browsers and the one herdr session the app made were stopped and deleted after the run.

Checks run:
- `npm run typecheck` (madhoobing-harness-ui): exit 0, no errors.
- `npx vitest run`: 23 files, 116 tests passed.
- `node --test factory-bridge/test/*.test.mjs`: 77 pass, 0 fail.

## Verdict

| # | Done when | Verdict |
|---|-----------|---------|
| B033-1 | `/files` serves HTML and SVG with `Content-Security-Policy: sandbox allow-scripts` | Holds |
| B033-2 | A page under `/files` cannot open `/ws` | Holds |
| B033-3 | Evidence markdown goes through the sanitizer | Holds (with a gap: forms survive, see F3) |
| B033-4 | `projects:create` refuses a name with `/` or `..` | Partly holds: escapes are refused, but `x/../y` and `../projects/z` are accepted |
| B033-5 | Existing HTML artifacts still render the same | Holds for the repo's self-contained pages. Does not hold for HTML that loads sibling files (F2) |
| B034-1 | Control chars [\x00-\x1f\x7f] except newline stripped before typing | Holds |
| B034-2 | No raw pane text posted; refused command posted as rule and first word only | Holds as written. The first word can be the secret (F5) |

## B033 evidence

### 1. Headers on /files
`curl -D -` with the session cookie:
- `attack/evil.html`: `Content-Type: text/html`, `X-Content-Type-Options: nosniff`, `Content-Security-Policy: sandbox allow-scripts`.
- `attack/evil.svg`: `image/svg+xml`, same CSP.
- `EVIL.HTM` (upper case), `link.png` (symlink to evil.html), `link2.txt` (symlink to evil.svg), `evil%2ehtml`, Range request (206): all carry the CSP. The type comes from the real path, so a symlink cannot remove the sandbox.
- `.md` is `text/markdown`, no CSP (it is not run by the browser).
- No session: 401. `..%2f..%2fud/password`: 403.

### 2. /ws from a /files page
- `evil.html` top level: `origin: null`, `document.cookie` throws SecurityError, localStorage throws, `new WebSocket('/ws')` gets error, close code 1006. `fetch` of `.factory/credentials.md` and of `/` fail. Screenshot: `B033-evil-html-toplevel.png`.
- `evil.html` in an iframe inside the signed-in app: same results, and `parent.document` throws SecurityError. Screenshot: `B033-evil-html-in-app-frame.png`.
- `evil2.svg` top level (beacon): `origin=null`, cookie SecurityError, fetch of credentials fails, `ws=ERROR`.
- Server side: an upgrade to `/ws` with the valid cookie and `Origin: null` gets `403 Forbidden`. The same origin gets `101`. No cookie gets `401`.
- A sandboxed page's image request to `/files/...` carries no session cookie (load fails, 401), so it cannot read project files either.

### 3. Evidence markdown
Ticket B001 in a scratch project, evidence `attack/evidence.md` with `<script>`, `<img onerror>`, `<iframe>`, `javascript:` links (HTML and markdown), `<svg><script>`, `<style>`, `style=`, and a `<form action="/logout" method="post">`. Opened from the Board panel's evidence list. Rendered HTML:
`<h1>Evidence</h1> <img src="x"> <p><a>click</a></p> <p>styled</p> <form action="/logout" method="post"><button>go</button></form> <p><a>mdlink</a></p> <p>normal <strong>bold</strong> text</p>`.
No script ran (`window.__pwn1..4` all null, title unchanged, no dialog). Screenshot: `B033-evidence-md-board.png`.

### 4. projects:create over /ws
- `../escape`, `a/b`, `..`, `/tmp/abs`: refused, "Projects live in <root>, one folder each."
- `x/../y`: accepted, project made at `<root>/y`.
- `../projects/z`: accepted, project made at `<root>/z`.
- `projects:init` with `../evil` and `x/../../evil2`: refused.
Nothing escaped the projects folder. But the line says a name with `/` or `..` is refused, and these two names are not.

### 5. Existing HTML artifacts
- `.factory/plans/M12-agents-keep-going.html` copied into a project and opened at `/files/...`: renders fully (CDN Tailwind and daisyUI load, no console errors). Screenshot: `B033-M12-plan-sandboxed.png`.
- All five HTML files under `.factory/plans/` and `.factory/artifacts/` in this repo use no relative assets and no storage APIs, so they are not affected.
- See F2 for pages that do use sibling files.

## B034 evidence

Driver: `<scratch>/b034.mjs`, which imports `bridge.mjs`, `session.mjs`, `orbit.mjs` and the test fake Orbit and fake tmux. Output: `B034-bridge-drive.log`.

### 1. Control bytes
- `createTmux(fake).type("eng", payload)` with every byte 0x00-0x1f, 0x7f, `ESC[201~`, OSC 52, Ctrl-C, NUL, 0x9b, 0x85, U+2028. Typed text: `"A\nB[201~C]52;c;ZXZpbA==DEF2JGH I"`. No C0 or DEL byte left, newline kept, ESC gone so the sequences are inert text.
- Full pickup of an Orbit issue with title `Pwn\x1b[2J\x1b]0;t\x07` and a description with Ctrl-C, Ctrl-D, CR, `ESC[201~`, DEL, NUL, Ctrl-U: typed line has no byte in [\x00-\x1f\x7f].

### 2. Pane text and refused commands
- Silent session with `export AWS_SECRET=AKIAPANESECRET` in the pane: one admin comment, "No report and no question from session eng for 10 minutes. Open the session on the runner to see why." The pane secret is in no Orbit call.
- Refused `PGPASSWORD=s3cret psql -c "DROP TABLE x"` posted: `Refused in session eng: PGPASSWORD=s3cret (rule: DROP TABLE)`. The secret goes to Orbit.
- Refused `psql "postgres://u:s3cret2@db/x" ...` posted `psql`; `curl -H "Authorization: Bearer s3cret3" x; terraform destroy` posted `curl`. No secret.
- The rule is a fixed label from `.factory/hooks/cloud-guard.mjs`, not command text.

## Other findings

- **F1 (high): the /preview proxy lets a project page act as the web app.** A page served by a project's dev server, reached at `/preview/<port>/` after the app is told about the port (a project handoff or the address bar), runs on the app's own origin. Test: python http.server on 18788, `preview:navigate http://localhost:18788/index.html`, then load `/preview/18788/index.html` signed in. Beacon: `origin=http://127.0.0.1:18733`, `ws=OPEN`, `projects:list` answered over /ws, and `fetch` of `.factory/credentials.md` returned `SECRET_TEST_VALUE=hunter2-canary`. The B033 goal ("a project HTML file cannot act as the Harness web app") is not met for this path. It is outside the /files Done-when lines.
- **F2 (medium): sandboxed HTML can no longer load its own sibling files.** A page with `<img src="pic.png">` and `<link rel=stylesheet href="s.css">` next to it loads neither, top level or in the app frame: the opaque origin sends no SameSite=Lax session cookie, so `/files` answers 401. Before the sandbox these loaded. HTML reports with screenshots, coverage or Playwright reports, and multi-file mocks now render broken. Screenshot: `B033-relative-assets.png`. Pages that call `localStorage` without try/catch will also throw now.
- **F3 (low): the sanitizer keeps `<form>` and `<button>`.** One click on the evidence form's button posted `/logout` and signed the user out (the old session cookie then got 401). The app page at `/` has no CSP `form-action`, so a form in evidence can also post to another site, for example a fake "re-enter password" field.
- **F4 (low): the desktop `projects:create` path has no name check.** `createProject` in `src/core/factory.ts` uses `path.join(parent, name)` directly. Only the web handler checks the name. The desktop parent comes from a folder dialog, so the risk is lower.
- **F5 (medium): the refused-command first word can be the secret.** An env assignment prefix (`PGPASSWORD=...`, `AWS_SECRET_ACCESS_KEY=...`) is the first word. Skip leading `NAME=value` words, or post the rule only.
- **F6 (low): C1 controls (0x80-0x9f) are not stripped.** `\x9b` (CSI) and `\x85` reached `send-keys -l`. The Done-when names only [\x00-\x1f\x7f], so this is not a failure.
- **F7 (side effect): creating a project from the web app starts a herdr session in the user's real herdr** (`h-demo-...`). The verifier stopped and deleted it after the run.
- Note: the bridge logs `keepGoing ... Unexpected end of JSON input` in the scratch checkout, which has no `./factory`. Seen only in the test driver.
