# Project terminal folder check

## Requirement

New project terminals open in the project folder. Existing panes remain alive.

## Cause and reproduction

The installed Agentic-lab dock attached to workspace w2, named ~. Its panes reported /Users/alihussain as their folder.
Creating a tab through the terminal keyboard controls made w2:t4 in the same home folder. Only this probe tab was closed.
The client process used the project folder, but its restored server workspace kept the home folder.

## Change review

The shared terminal open handler now selects or creates the project workspace through its named server socket.
The workspace helper keeps its original default socket for existing callers.
The desktop and web hosts use the same terminal handler and receive its asynchronous result.
No shell startup files, global terminal settings, user panes, or server processes are replaced by this code.

## Checks

- The remaining commands ran separately and exited 0: node scripts/evidence-check.mjs (16/16), node scripts/source-control-check.mjs (15), node scripts/context-menu-check.mjs (2/2), node scripts/paste-check.mjs (3/3), and node scripts/web-check.mjs (79/79).
- git diff --check exited 0.
- The fixed dock check exited 0 with 20/20 checks passed, including the restored home workspace, a new tab, workspace reuse, and original pane survival.
- The Mac package build, npm run check:signing, and npm run check:packaged exited 0. All 14 packaged checks passed.
- npm run check passed the desktop, herdr, create, dock, Lavish, overlay, notes, skills, and review stages. It then exited 1 at scripts/update-check.mjs:92: "locator.click: Timeout 30000ms exceeded" and "element is outside of the viewport". The update dialog appears before any dock exists. This unrelated finding is parked in M000.
- Before the fix, the live dock regression exited 1 with 18/20 checks passed.
- The failures were "FAIL a restored home workspace does not replace the project folder" and "FAIL a new terminal tab starts in the project folder". Both reported /Users/alihussain.
- npm run build and npm run typecheck exited 0 after the fix.
- The first npm test run overlapped the build's embedded template refresh. Its fixture failed with "Command failed" at factory.mjs create. The next run after the build exited 0 with 87/87 tests passed.
- The first draft of the regression setup assumed a headless server made an initial pane. It failed with "TypeError: Cannot read properties of undefined (reading 'pane_id')". The setup now creates its home workspace explicitly.

## Installed app

The replacement at /Applications/Harness.app passed codesign --verify --deep --strict.
Its app.asar hash matches the build: fc6d34cf187e77ea2963d59f7fcecfd838b2de9d6cc6bb77743d34be75079bd7.
The old app remains at /Users/alihussain/Library/Caches/Harness-B020-uKBTcy/Previous-installed.app.

Opening Agentic-lab selected its project workspace w3. Clicking the plus button created w3:t2.
Running pwd in that new terminal printed /Users/alihussain/Documents/Projects/Agentic-lab.
The native app screenshot showed that output and the project prompt.
The original panes w2:p1, w2:p2, and w2:p3 kept their terminal IDs. All 16 original server PIDs stayed alive.

The new terminal remains open for the user. No agent or user terminal was closed during this fix.
