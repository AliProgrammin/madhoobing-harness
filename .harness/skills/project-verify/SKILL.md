---
name: project-verify
description: The facts of the Harness app that the verify skill needs - how to start it beside the user's own copy, and what breaks it. Read it together with verify.
---

Facts only. The method is in the verify skill, and it wins when two lines differ. Work in `madhoobing-harness-ui`.

- **Start:** `npm run build`, then `HARNESS_E2E=1 HARNESS_USER_DATA=<new empty folder> npx electron .`. With `HARNESS_E2E=1` no window shows on the screen of the user. The empty folder keeps the user's own projects and chats out.
- **In a browser:** `npm run web -- --projects <folder> --port 8080`. The first visit asks for the token in `~/.harness-ui/setup-token`. The keys there use Ctrl, not Cmd.
- **Test data:** `makeFixture()` in `scripts/_fixture.mjs` makes a project with slices, pictures and one commit. Each `scripts/*-check.mjs` shows one part of the app in use. `CHECK_SHOTS=<folder>` keeps pictures.
- **Real agents cost quota.** For a check that lets an agent write, set both `HARNESS_CLAUDE_BIN` and `HARNESS_CODEX_BIN` to a small stand-in script. Set `INTERROGATOR_BIN=/usr/bin/false` when no review page may open.
- **An agent in a chat opens its review page in the browser of the user**, also from a test copy. Always start the copy with `INTERROGATOR_BROWSER=none`. On 2026-12-25 the user got a plan of a made-up project and answered it, because `NO_BROWSER` does nothing.
- **No second download:** `HARNESS_T3_BIN` names the installed T3 Code, in `~/Library/Application Support/madhoobing-harness-ui/t3/runtime/`.
- **User test:** Codex cannot start Electron in its safety box, so `second-check.mjs run` ends with exit 3. Use `prepare` and one fresh subagent at once. The copy has no `out/`, so the brief must say `npx electron-vite build` (2 seconds).
- **Window size:** in a hidden window use `BrowserWindow.setContentSize`. The chat page does not follow `setViewportSize`, so it looks cut in the picture when it is not.
- **Find a review page** by its address in `.harness/state/reviews/*/request.json`. Its title is the subject of the plan and changes.
- **Breaks easily:** a long path or a long answer in a button, a window of 1080 px, a file that another program changes while it is open, a project folder that is gone, a page that closes itself, a paste of a picture in the terminal, and a second chat of the same project.
- **Paste in the terminal:** send it to `.xterm-helper-textarea`. A test that sends it to the box around it passes and proves nothing.
- **Never:** Brave, the installed app, a chat of the user, or `pkill`. Stop only the process that you started.
- **Not from here:** the real message on the Mac and its click. The slice `notification` tells a person how to try it.
