---
id: B008
title: Mouse wheel cannot browse earlier Claude messages
milestone: 
blocked-by: []
---

## Goal

The dock's mouse wheel browses earlier Claude Code messages without exposing xterm redraw history.

## Done when

- [ ] Wheel gestures reach the focused Herder pane and move through its available history
- [ ] Claude Code receives wheel input and can display earlier conversation messages
- [ ] xterm retains no independent scrollback made from stale full-screen redraws

## Notes

Forward wheel input to the nested application. Keep xterm `scrollback: 0`; these are separate
controls, and only xterm's duplicate history caused the original broken-frame display.
