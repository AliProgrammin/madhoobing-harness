# Verify M7 - blind verification

Date: 2026-09-06. Verifier had the requirements only. Built app at `madhoobing-harness-ui`, driven
headless with Playwright's Electron launcher against three scratch projects made with
`factory.mjs create`: `tidepool` (11 artifacts of every kind, made-up credentials), `empty-cove`
(no artifacts, no credentials.md, no Try it yourself lines), `reef` (60 artifacts).

Checks run:
- `npm run build` - exit 0.
- `npx vitest run` - 13 files, 64 tests, all passed.
- `npm run typecheck` - exit 0, no output.

Screenshots: `.factory/artifacts/verify-M7-*.png`. Driver script and logs in the session scratch
folder (`verify-M7/drive.mjs`, `run-*.log`).

## F033 - the artifacts page is not cluttered

1. Toggle, two-pane layout, remembered, groups by id, Other, collapse, newest first - HOLDS.
   - Toolbar has a `List` / `Grid` segment (`aria-label="Layout"`). Default is the list (two-pane).
   - Choice is stored in `localStorage` key `harness.artifacts.layout`. After choosing Grid and
     reloading the window, Grid came back (`after reload, layout: grid`).
   - Groups seen for tidepool: `F030, C006, F020, Other, M7, B012, F010, F004, F061`. `verify-F061.md`
     sits under F061, `F004-opencode-live.txt` under F004, `shot-2026-09-02.png` under Other.
   - Clicking a group header collapsed it (11 files listed -> 10, `aria-expanded=false`) and
     expanded it again.
   - Groups are ordered by the newest file in them; `test/artifacts.test.ts` covers the order and
     the reef run showed the same (`F001` first, then `Other`, then `F011`...).
   - Screenshot: `verify-M7-artifacts-list-light.png`, `verify-M7-artifacts-tidepool-list-dark.png`.

2. Search filters by name, kind filters stay and combine - HOLDS.
   - Typing `F00` left only `F004-opencode-live.txt`; filter counts updated (`All 1, Docs 1`,
     the rest disabled at 0).
   - Typing `M7` gave `M7-shot.png, M7-code.ts`; then `Images` gave `M7-shot.png` alone.
   - No match shows `Nothing matches - No file of that kind has that in its name.`

3. Selecting shows in the right pane; html opens in browser on a second action; lightbox gone;
   images and video in the pane - HOLDS.
   - Each pick rendered in the right pane without leaving the tab.
   - `B012-mock.html` rendered in a sandboxed iframe (`sandbox="allow-scripts"`) with an
     `Open in browser` button; clicking it switched to the Browser tab and the browser view loaded
     the file (`web contents: file:///.../B012-mock.html`). Screenshot `verify-M7-viewer-html.png`,
     `verify-M7-browser-after-open.png`.
   - `grep -rni lightbox src` returns nothing; no `.lightbox` element in the DOM.
   - `M7-shot.png` rendered as an `<img>` in the pane (`verify-M7-viewer-image.png`). Video is
     rendered by a `<video controls>` in the same component (read in `ArtifactViewer.tsx`; no video
     file was tested end to end).

4. 60 artifacts: one frame, scroll only inside the panes - HOLDS, with a measurement note.
   - reef: 60 files listed in 10 groups; first list node visible 75 ms after the tab click
     (includes the IPC read). A `PerformanceObserver` on `longtask` saw no long task (>50 ms)
     during the mount. A search change re-rendered in 15 ms; clearing it back to 70 nodes took
     41 ms measured to the second animation frame. No visible jank.
   - `document.documentElement.scrollHeight <= innerHeight` (body does not scroll). The list
     pane (`.tree-body`, overflow-y auto, scrollHeight 1760 / clientHeight 691) and the editor pane
     (`.ed-body`) scroll on their own. Screenshot `verify-M7-artifacts-60.png`.

5. Empty state and both themes - HOLDS.
   - empty-cove shows `No artifacts yet - Mocks, screenshots and recordings land in
     .factory/artifacts/ the moment the agent writes one.` and the right pane says `Pick an
     artifact`. Screenshots `verify-M7-artifacts-empty-cove-light.png`,
     `verify-M7-artifacts-empty-cove-list-dark.png`.
   - List, grid and viewer look intentional in both themes: `verify-M7-artifacts-grid-light.png`,
     `verify-M7-artifacts-tidepool-grid-dark.png`, `verify-M7-viewer-json-dark.png`,
     `verify-M7-viewer-xlsx-dark.png`.

## F034 - in-app viewer

1. Text: md as markdown, json pretty-printed, txt and code monospace with line numbers - HOLDS.
   - `verify-F061.md` rendered `<h1>`, `<strong>`, `<ul>`, `<pre><code>`.
   - `F010-board.json` (written on one line) showed 13 numbered lines, indented by two spaces.
   - `F004-opencode-live.txt` and `M7-code.ts` showed numbered lines in
     `ui-monospace, "SF Mono", "JetBrains Mono", Menlo, Consolas, monospace`.
   - Screenshots `verify-M7-viewer-markdown.png`, `verify-M7-viewer-json.png`, `verify-M7-viewer-txt.png`.

2. PDF through Chromium's viewer, no new dependency - HOLDS.
   - `C006-report.pdf` loads in an iframe at `harness-file://<id>/.factory/artifacts/C006-report.pdf`.
     A web contents of type `remote` at `chrome-extension://mhjfbmdgcfjbbpaeojofohoefgiehjai/index.html`
     (Chromium's PDF viewer) appeared while it was open. The screenshot shows Chromium's toolbar,
     `1 /` page count and the page thumbnail; the main page area paints blank headless, as
     expected. `verify-M7-viewer-pdf.png`.
   - `package.json` has no pdf library; `grep -i 'pdfjs|pdf.js|pdf-lib'` on the renderer bundle: 0 hits.

3. Office: docx as HTML, xlsx as tables one tab per sheet, main process, dynamic import, cached
   by path and mtime - HOLDS.
   - `C006-notes.docx` (minimal docx from python zipfile) rendered `<h1>Tidepool release note</h1>`,
     `<strong>Bold words</strong>`, and the literal `<script>alert(1)</script>` as text.
   - `F030-costs.xlsx` rendered tabs `Budget` and `People` with column letters and row numbers;
     both tables had the right cells. `verify-M7-viewer-xlsx.png`.
   - `src/core/files.ts office()` runs in main (IPC `files:office`), uses
     `await import('mammoth')` / `await import('xlsx')` on first use, and keeps a `Map` keyed by
     resolved path with the file's `mtimeMs`; `out/main/index.js` line 187-190 keeps the dynamic
     imports. `test/office.test.ts` covers conversion, cache hit, cache miss on mtime change.

4. Renderer bundle grew by less than 50 KB gzipped, no office or PDF library in it - HOLDS (by proxy).
   - Bundle `out/renderer/assets/index-uPePsp_X.js`: 1,274,928 bytes raw, 255,053 bytes gzipped.
   - I cannot read git history, so growth is measured by what the viewer pulls in:
     `sanitize.ts` bundled with esbuild (marked + dompurify, minified) is 67,564 raw /
     22,877 gzipped. The viewer components are a few KB more.
   - Renderer bundle grep: `mammoth` 0 hits, `sheetjs|xlsx` 1 hit (the `.xlsx` extension string),
     `pdfjs|pdf.js|pdf-lib` 0 hits.

5. Markdown sanitised, proved by test and in the running app - HOLDS.
   - `test/sanitize.test.ts` has three tests including a `<script>` in markdown; all pass.
   - `verify-F061.md` carries `<script>window.__pwned = true; alert('pwned')</script>` and
     `<img src=x onerror=...>`. In the app: rendered HTML has 0 `<script>`, the `img` kept `src`
     and lost `onerror`, `window.__pwned` stayed undefined, and no dialog fired (a `dialog`
     listener was armed the whole run).

6. Format with no viewer: name, size, `Open elsewhere` - HOLDS.
   - `F020-bundle.zip` shows `F020-bundle.zip`, `zip · 3 KB. No viewer for it here yet...`, and an
     `Open elsewhere` button. `verify-M7-viewer-unknown.png`.

7. `npx vitest run` green - HOLDS. 64/64.

## F035 - copy and paste

1. Cmd+C / Cmd+V / Cmd+X / Cmd+A in the browser tab - HOLDS, with a headless limit.
   - The app keeps Electron's default application menu; its Edit menu carries the
     `cut, copy, paste, pasteandmatchstyle, delete, selectall` roles, which is what the keys run.
   - On the browser view's web contents, the role commands work end to end: `copy()` put
     `Selectable text on the mock page. a link` on the clipboard; `paste()` put
     `pasted-from-clipboard` into the page's input; `selectAll()` then `cut()` emptied the field
     and left `pasted-from-clipboard` on the clipboard.
   - The key-to-menu step cannot be driven headless: the offscreen window never has OS focus,
     so `webContents.getFocusedWebContents()` is undefined and a synthetic Cmd+C sent with
     `sendInputEvent` did nothing. Same keystroke sent through Playwright to the app window did
     copy, which proves the key path in the app window.

2. Right-click menu in the browser tab - HOLDS, with one deviation.
   - Emitting `context-menu` on the view and capturing `Menu.buildFromTemplate`:
     - plain page, nothing selected: `Back (disabled), Forward (disabled), Reload, -, Copy (disabled), Select All`
     - text selected: `Copy` enabled
     - in a field: `Copy, Paste, Cut, Select All`
     - on a link: adds `-, Copy Link, Open Link in Browser Tab`
   - `Copy Link` click put `https://example.test/link` on the clipboard.
   - Deviation: `Paste` and `Cut` are hidden outside a field, not shown disabled. The requirement
     says items that do not apply are disabled. `Copy`, `Back`, `Forward` follow the rule.
   - `test/menu.test.ts` covers the same four shapes.

3. Viewer: text selectable, Cmd+C copies, right-click offers Copy and Select All - HOLDS.
   - Selected the first paragraph of the markdown view and pressed Cmd+C: clipboard read
     `A markdown file with a list.`. `user-select` is `auto` on the document.
   - `context-menu` on the app window built `Copy (disabled with nothing selected), Select All`,
     and `Copy, Paste, Cut, Select All` in a field.

4. Menu items copy real text, pasted into the app's search field - HOLDS.
   - Clipboard text from the page copy pasted into the Artifacts search field with Cmd+V:
     field read `Selectable text on the mock page. a link`. `verify-M7-paste-into-search.png`.
   - The `Paste` role run on the app window put `menu-paste-text` into the same field.

## F036 - icon

1. `resources/icon.png` 1024 square, `icon.icns` exists, window icon points at the png, both show a
   pixel-art octopus - HOLDS.
   - `sips`: pixelWidth 1024, pixelHeight 1024, png. `icon.icns` is 844,606 bytes with entries
     ic04, ic05, ic07, ic08, ic09, ic11, ic12, ic13, ic14 (16 to 1024 px).
   - `out/main/index.js` line 1304: `icon: path.join(dir, "../../resources/icon.png")`, which
     resolves to the file. `package.json` `build.mac.icon` is `resources/icon.icns`.
   - The png is a purple pixel-art octopus with a visor, holding a wrench, a screwdriver, a
     terminal and a pen, on a navy rounded square.

2. Reads at 16, 32 and 128 px - HOLDS at 128 and 32, weak at 16.
   - Downscaled with `sips -Z`. At 128 the octopus, tools and face are clear. At 32 the purple
     octopus shape and eyes read. At 16 it is a purple blob with two light dots on navy; it reads
     as the app's mark by colour, not as an octopus. Files in scratch `icon-16.png`, `icon-32.png`,
     `icon-128.png`.

## C006 - credentials and Try it yourself

1. Two labelled groups with the file each comes from, each with `Edit` opening the file in
   Files - HOLDS.
   - Heads read `TRY IT YOURSELF .factory/memory.md Edit` and
     `CREDENTIALS .factory/credentials.md · local Reveal Edit hide`.
   - `Edit` on the first opened the Files tab on `memory.md`; on the second, `credentials.md`.
     `verify-M7-strip-edit-memory.png`, `verify-M7-strip-edit-credentials.png`.

2. Every non-empty line of credentials.md shows; `key: value` splits - HOLDS.
   - File lines: `# Tidepool logins`, `Staging admin: admin@example.test / Correct-Horse-7`,
     `- Staging password: Correct-Horse-7`, `## Third party`, `API token: tp_test_abc123`,
     `a bare line with no colon at all`.
   - Rows shown: `Staging admin`, `Staging password`, sub-heading `THIRD PARTY`, `API token`,
     and `note` for the bare line. The plain (non-bullet) line shows; the bullet line shows.
   - The first-line title `# Tidepool logins` is not shown (treated as the file's title).

3. Masked by default, one control reveals, Copy always copies the real value - HOLDS.
   - All four credential rows render `••••••••••` with `data-masked`. `Reveal` shows the values;
     `Mask` hides them again. With the rows masked, `Copy` on the first row put
     `admin@example.test / Correct-Horse-7` on the clipboard.
   - `verify-M7-strip-masked.png`, `verify-M7-strip-revealed.png`.

4. Strip on every project; empty text says where a url and a password go; offers to create
   credentials.md - HOLDS.
   - The strip rendered on tidepool, empty-cove and reef.
   - empty-cove (no credentials.md, no notes): left says `Nothing here yet. Put a url or an
     account under Try it yourself in memory.md, one line each.`; right says `Nothing here yet.
     Put a password in credentials.md as label: value, one line each. The file is gitignored and
     no agent reads it.`; head shows `Create credentials.md`. Clicking it wrote the file with a
     one-line comment and the head switched to `Edit`. `verify-M7-strip-empty.png`,
     `verify-M7-strip-created.png`.

5. No harness CLI code reads credentials.md - HOLDS for the CLI, with a caveat on the app side.
   - `madhoob-harness/bin/factory.mjs`: `credentials` appears at line 47 (a path constant) and
     line 475 (in `IGNORE_RULES`, so the watcher ignores it). No read.
   - App: the only reader is `readHandy` in `src/core/factory.ts`. It runs in the Electron main
     process. Caveat: `src/core` is also used by the web host in `src/server/index.ts`
     (`{ ...handlers(), ...webHandlers(handlers()) }`), and `project:state` includes `handy`, so
     the web server (behind its auth) serves credentials.md values to a browser client too. That
     is not the CLI, but it is a second process beside main that reads the file.

## Outside the requirements

- `Open elsewhere` shows twice for a file with no viewer: once in the pane header and once in the
  pane body (`verify-M7-viewer-unknown.png`).
- A fenced code block in markdown renders as a small inline pill (`const x = 1`), not a
  full-width block (`verify-M7-viewer-markdown.png`).
- Text and code views show a trailing empty numbered line for a file that ends with a newline
  (`4` on a three-line file).
- In the grid layout, clicking a card switches the page to the two-pane layout without saving
  that choice, so the next visit is back on grid. Reasonable, but the toggle and the click disagree.
- Small images render at native size in the pane (a 32 px image is a 32 px dot in a large pane).
- The empty state shows two empty panels side by side (`No artifacts yet` and `Pick an
  artifact`). It is clean but the right one has nothing to say when the list is empty.
- The credentials file's first heading line is dropped; later headings show as sub-headings.
- The Try it yourself url is truncated with an ellipsis in the strip (`https://tidepool-sta...`);
  `Open` and `Copy` still carry the whole value.
- An `<img src=x>` kept from sanitised markdown shows a broken-image glyph and logs
  `ERR_FILE_NOT_FOUND` in the console.
- Icon at 16 px: reads as a purple mark, not as an octopus.

## Summary

| Ticket | Line | Verdict | Evidence |
|---|---|---|---|
| F033 | toggle, two-pane, remembered, groups, Other, collapse, newest first | holds | run log; list screenshots; artifacts.test.ts |
| F033 | search + kind filters combine | holds | `M7` -> 2 files, + Images -> 1 |
| F033 | select shows in pane; html second action; lightbox gone; image/video in pane | holds | viewer-html, browser-after-open, viewer-image |
| F033 | 60 artifacts, one frame, panes scroll | holds | no long task; 15/41 ms; body does not scroll; artifacts-60 |
| F033 | empty state; light and dark | holds | empty-cove light/dark; list/grid dark |
| F034 | md, json, txt, code | holds | viewer-markdown/json/txt |
| F034 | pdf via Chromium, no dependency | holds | viewer-pdf; PDF extension web contents |
| F034 | docx/xlsx in main, dynamic import, cache | holds | viewer-docx/xlsx; files.ts; office.test.ts |
| F034 | bundle < 50 KB gz, no office/pdf lib | holds (proxy) | marked+dompurify 22.9 KB gz; bundle greps |
| F034 | markdown sanitised, test and app | holds | sanitize.test.ts; no script, no dialog |
| F034 | no-viewer state | holds | viewer-unknown |
| F034 | vitest green | holds | 64/64 |
| F035 | Cmd+C/V/X/A in browser tab | holds (headless limit) | role commands on view; default Edit menu |
| F035 | right-click menu in browser tab | holds, deviation | Paste/Cut hidden outside a field instead of disabled |
| F035 | viewer select, Cmd+C, Copy/Select All | holds | clipboard read; menu template |
| F035 | menu copies real text, pasted into search | holds | paste-into-search |
| F036 | png 1024, icns, window icon, octopus | holds | sips; icns entries; main index line 1304 |
| F036 | reads at 16/32/128 | holds at 32 and 128, weak at 16 | icon-16/32/128 |
| C006 | two groups, files named, Edit | holds | strip-edit-* |
| C006 | every non-empty line, key: value split | holds | strip-revealed |
| C006 | masked, reveal, Copy real value | holds | clipboard read while masked |
| C006 | strip everywhere, empty text, create | holds | strip-empty, strip-created |
| C006 | no CLI reads credentials.md | holds, caveat | factory.mjs grep; web host also serves handy |
