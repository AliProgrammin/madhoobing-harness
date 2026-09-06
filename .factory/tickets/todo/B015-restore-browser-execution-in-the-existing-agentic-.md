---
id: B015
title: Restore browser execution in the existing Agentic-lab session
milestone: 
blocked-by: []
waiting-on: Approve replacement of the installed Harness app and restart of only the Agentic-lab herdr server. This ends its Claude, Codex, and shell panes. Preserve continuation IDs before restart.
owner: agent
---

## Goal

Restore file, hook, and browser execution in the affected Agentic-lab runtime.

## Done when

- [ ] The installed Harness app passes strict code-signature verification.
- [ ] A replacement Agentic-lab session reads the project and runs its hooks.
- [ ] Chromium opens and closes a probe page from that same session without the Mach-port failure.
- [ ] Existing user sessions end only with user approval, and their continuation paths are preserved.

## Notes


The current Agentic-lab server holds a Claude pane, a Codex pane, and a shell pane. C009 built and verified the replacement app. The current server still fails Chromium launch. See .factory/artifacts/C009-access-review.md. No restart or install occurred.
