---
id: B006
title: Scrolling the Herder dock exposes stale TUI redraw frames
milestone: 
blocked-by: []
---

## Goal

Scrolling the dock moves through Herder's pane history without exposing xterm's stale TUI frames.

## Done when

- [ ] A wheel gesture over the dock changes Herder's pane scroll offset
- [ ] The enclosing xterm viewport remains on its active frame with no independent scrollback
- [ ] Returning to the bottom restores the live pane without blank space or repeated dividers

## Notes

The dock embeds a full-screen Herder TUI. Herder already owns pane history, so xterm must not retain
a second history made from Herder's full-screen redraws.
