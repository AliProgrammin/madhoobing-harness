---
name: project-terminal-workspace
description: Diagnose a Harness terminal that opens outside its project folder.
scope: project
learned-from: B020
menu: bind a project dock to its named terminal workspace and test restored sessions
---

# Project terminal workspace

Read the named server's pane list. Compare its workspace and pane folders with the project folder.
The client's process folder does not change a restored server workspace. Select or create the project workspace through its named socket.
Preserve existing panes. Do not type a folder change into a pane that can contain an agent or an unfinished command.
Test a server with a home workspace before the app attaches. Create a new tab through the terminal controls. Check its folder and check that reattachment keeps the original panes.
Run the build before unit tests. The build replaces the embedded harness while fixture tests read it.
