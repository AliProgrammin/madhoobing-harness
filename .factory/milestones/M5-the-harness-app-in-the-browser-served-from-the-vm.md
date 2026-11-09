---
id: M5
title: The Harness app in the browser, served from the VM
requires: [F018, F019, F020, F021, F022, F023]
---

## Goal

The Harness app the user runs on the Mac opens as a web page served from the VM: the same board,
files, artifacts, browser tab and live agent terminal, for every project in one fixed folder on
the VM, behind one https link with a login and nothing else for the user to run.

## Ships when

- [x] The user opens one https link on any device, signs in once, and sees the Harness app with
      the TODO project: its board, files, artifacts, and the live terminal of the session the
      bridge drives.
- [x] Projects come from `/home/ubuntu/projects` on the VM. The user never sees a folder dialog
      or a VM path. A new project is created there or cloned there from a URL, in the app.
- [x] Nothing on the VM is reachable from the internet except through that link, and the link
      refuses every request without a session.
- [x] The Mac desktop app still works exactly as before.
- [x] Verified blind at the end, from the link, on a phone-sized and a desktop-sized window.
- 2026-11-09 Closed in the hygiene review: all tickets done or cancelled.

## Notes

Survey of `madhoobing-harness-ui` on 2026-09-04: electron-vite, React 19, zustand, xterm 6,
node-pty; no HTTP or WebSocket server anywhere. `src/main/index.ts:261-512` registers 54 invoke
channels in groups: projects 15, project 2, ticket 3, files 5, lavish 2, herdr 7, preview 9,
terminal 5, skills 5, theme 1. Six push channels in `src/preload/index.ts:112-118`. Terminal:
`src/main/terminal.ts:107-113` spawns herdr in node-pty, output to `terminal:data`; xterm in
`src/renderer/src/components/Dock.tsx:81-133`. Browser tab: a native `WebContentsView`
(`src/main/index.ts:104-135`). Registry under `app.getPath('userData')` (`src/main/registry.ts`).
All `.factory` writes shell out to the project's `.factory/cli.mjs` (`src/main/factory.ts:19-58`).
Electron-only calls: `dialog.showOpenDialog`, `shell.openPath`, `nativeTheme`, `WebContentsView`,
`app.dock`. The renderer loads `file://` media in `FilesPanel.tsx` and `ArtifactsPanel.tsx`.
herdr ships a `herdr-linux-x86_64` release binary (v0.8.2).

## Parked findings

- 2026-09-04: the fixture project `project9-lxin-lklrg` (gitignored, beside the app) had lost
  its `.factory`, so `e2e.mjs` and `overlay-check.mjs` failed on this Mac. Re-initialised with
  two tickets and four artifacts, two of them images. A check that depends on a folder outside
  the repo is fragile: the scripts must create their fixture.
- 2026-09-04: `lavish-check.mjs` fails 3 of 15 inside the `npm run check` chain and passes
  15 of 15 alone, twice each. Something an earlier script leaves behind (a dock pane, a Lavish
  server) changes what the pane prints. Not caused by F018.
- 2026-09-04: `herdr-check.mjs` and `create-check.mjs` need a running default herdr server and
  nothing starts one; on this Mac a tmux session `herdr` now runs `herdr server`.
- 2026-09-04 (F019): `README.md` in the app still lists `src/main/factory.ts` and friends under
  "How it is put together"; they moved to `src/core` in F018. Theme on the web is stored per
  browser, but the mount effect still follows the OS light preference, the same as Electron.
  "Reveal" buttons stay visible on the web and do nothing.

## Proof round 1, 2026-09-04

`.factory/artifacts/verify-F023.md`. Desktop path PASS end to end through the link; VM closed
except the link; an Orbit ticket (TODO-4) reached the runner's session in 45 s and the bridge
answered in Orbit in 41 s. Three breakers, now tickets: phone layout inside a project (F024), VM
paths on the page (F024), the check chain red on the lavish flake (F025). Parked below: the
dock's head labels look like tabs and are not; `.md` artifacts have no viewer; opening a project
on harness v10 shows the update modal first.

Proof rounds: 1
- 2026-09-04 (F024): a phone in landscape (844x390) gets the two-column layout at 390px tall.
  The old `@media (max-width:1080px){.dock{width:340px}}` rule is dead: the dock's remembered
  inline width wins.
- 2026-09-04 (F025): `scripts/_wheel.mjs`, `scripts/scroll-repro.mjs` and `scripts/packaged-check.mjs`
  still reference the fixture `project9-lxin-lklrg`; none runs in `npm run check`.

## Proof round 2, 2026-09-04

`.factory/artifacts/verify-F023-round2.md`. Every "Ships when" line PASS. One phone defect (the
dock header widened the page with several panes) fixed the same hour in 4e6e3a7. Parked from
the round:
- The dashboard says "WORKING 0 of 2" and "Idle" while the session is visibly building; the
  dock footer says Idle too. The agent status is not read from the session on the web.
- `Reveal` on a project card and "Reveal in Finder" in the tab bar exist on the web and do
  nothing.
- herdr's `ctrl+b c` waits silently for a tab name, so typed text becomes the name; stray tabs
  named `echo verify-F023-r2` and `4` sit in the todo session on the runner.
- At 1440x900 the terminal's last one or two columns are cut at the dock's right edge.
- The `Browser` tab label clips to `B` at 390 wide inside its own strip.
- The dock header shows the VM hostname, and the bridge's Orbit comment carries it in full.
- `/files/x/y` answers 401 without a session where other paths answer 302.

Proof rounds: 2

## Evidence

- 2026-09-04 .factory/artifacts/verify-F023-round2.md - blind verification, round 2, every line PASS
