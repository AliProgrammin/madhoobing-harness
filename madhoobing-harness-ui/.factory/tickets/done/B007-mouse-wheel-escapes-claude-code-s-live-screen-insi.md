---
id: B007
title: Mouse wheel escapes Claude Code's live screen inside Herder
milestone: 
blocked-by: []
---

## Goal

The mouse wheel cannot move an embedded Claude Code session away from its live screen.

## Done when

- [ ] Wheel gestures over the dock do not reach Claude Code or Herder's pane history
- [ ] The dock remains on the same live frame after repeated wheel gestures
- [ ] Keyboard input and Herder's explicit `ctrl+b [` history command remain available

## Notes

Claude Code handles terminal mouse reporting itself. Forwarding the dock's wheel into the nested
TUI opens Claude's old conversation frames, which looks like terminal corruption to the user.
