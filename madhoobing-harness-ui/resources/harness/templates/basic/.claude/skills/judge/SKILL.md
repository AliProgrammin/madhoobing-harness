---
name: judge
description: Score a build against reference images with a panel of fresh judges, and print the score line of a target. Use only for a milestone whose target the user set with a judge rubric. Do not use it for normal work.
menu: a score from a panel of fresh judges, for a target with reference images
order: 14
optional: true
keywords: judge panel, judge rubric, reference images
harness: true
---

# Judge

Use this skill only for a milestone with a target that the user set. The target must name
this skill. It gives a number to a goal with no plain test, for example "the game must
look like Skate 1".

## 1. Inputs from the user

- **References**: one image for each named state in `.factory/references/`, for example
  `trick-kickflip.png`. The file name is the state name.
- **Rubric**: `.factory/references/rubric.md`. `rubric.example.md` in this folder shows the
  form.

The references and the rubric belong to the user. Do not change them. When a reference is wrong
(Skate 3, not Skate 1), ask the user.

## 2. Capture the same states

Capture each state from your build. Use the same file name in `.factory/references/captures/`,
for example `captures/trick-kickflip.png`. For a web build, use the `browser-qa` skill:

```
playwright-cli screenshot --filename=.factory/references/captures/trick-kickflip.png
```

Use the same viewport, the same moment and the same camera for each run.

## 3. Run the panel

Delete `.factory/references/scores/` first. Then print the brief:

```
node .claude/skills/judge/score.mjs brief
```

The brief holds the rubric and the image paths. Give each judge this text and nothing more.
Do not give a judge your plan, your diff, the code, the ticket or your reasoning.

- **Claude Code**: start 3 `general-purpose` subagents. Each gets the brief as its whole prompt.
- **Codex and other runtimes**: start 3 subagents with the subagent tool of the runtime.
- **Codex judge**: when `codex` is installed and the runtime is not Codex, also run
  `node .claude/skills/judge/score.mjs codex`. It runs `codex exec` read-only in an empty
  folder, and writes `scores/codex.json`.
- **No subagent tool**: run the Codex judge 3 times. After each run, rename
  `scores/codex.json` to `scores/codex-<n>.json`. Without Codex, stop and tell the user. You
  cannot judge your own work.

Save the last JSON object of each judge answer, without changes, as
`.factory/references/scores/<judge>.json`, for example `scores/judge-1.json`.

## 4. Print the score line

```
node .claude/skills/judge/score.mjs
```

It prints one line: `{"score": <median of the cases>, "cases": {"<state>": <median of the judges>}}`.
This is the line that `factory target run` reads. The script fails and names the cause in these
cases:

- A reference has no capture.
- A judge file has no score from 0 to 1 for a state.
- A judge file is older than an image. Then it scored an old build.

Read the reasons of the judges. Fix the state with the lowest score first.
