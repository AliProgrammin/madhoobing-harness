# Judge panel on the F066 fixture - 2026-11-03

## Fixture

The fixture was a scratch folder outside the repo, with 3 generated PNG images of 320x240 and 3 captures. The folder is deleted now.

| State | Reference | Capture |
|---|---|---|
| kickflip | green, tall white bar in the center | green, wide white bar at the bottom |
| menu | dark gray, yellow circle | light gray, same yellow circle |
| sunset | blue, red square | the same image |

Rubric: 0.5 for the background color and brightness, 0.5 for the form, size and position of the shape.

## Panel

Each judge got the output of `score.mjs brief` and nothing more.

- 3 Claude Code `general-purpose` subagents (claude-1, claude-2, claude-3).
- 1 Codex judge: `node score.mjs codex` ran `codex exec -s read-only` in an empty temp folder. Time: 15 s.

| Judge | kickflip | menu | sunset |
|---|---|---|---|
| claude-1 | 0.5 | 0.5 | 1.0 |
| claude-2 | 0.5 | 0.5 | 1.0 |
| claude-3 | 0.5 | 0.5 | 1.0 |
| codex | 0.5 | 0.5 | 1.0 |

Each judge gave the same reasons: kickflip has the wrong shape, menu has the wrong background, sunset matches.

## Score line

`node score.mjs <fixture>` printed this line and exited 0:

```
{"score":0.5,"cases":{"kickflip":0.5,"menu":0.5,"sunset":1}}
```
