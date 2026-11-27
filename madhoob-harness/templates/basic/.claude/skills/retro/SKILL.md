---
name: retro
description: Turn real session friction or recurring transcript failures into verified project checks, learned skills, or harness fixes. User-invoked only when you want to review what slowed work down and fix the setup.
menu: turning session friction and past transcript patterns into verified setup fixes
order: 15
optional: true
harness: true
disable-model-invocation: true
---

# Retro

Turn real friction from this session - or recurring failures across recent transcripts - into
small, verified fixes before context is lost. The output is verified fixes (or `"no setup change
warranted"`), never a long list of vague lessons.

## 1. Collect real friction only

Choose one scope based on what the user asked:

- **This session:** list only concrete moments that happened here - user corrections (quote the
  words), missed rules, work done twice, broken assumptions, tool workarounds, or steps pushed to
  the user that an agent could run.
- **Past sessions (up to 10 transcripts):** scan recent project records (`~/.claude/projects/`,
  `~/.codex/sessions/`, `~/.cursor/chats/`, `~/.local/share/opencode/opencode.db`) and count
  recurring failures: skipped skills, repeated user corrections, false-done reports, redundant
  tests, and sleep or heredoc loops. Quote one line per pattern.

Leave out successes and hypothetical risks. An item with no real incident is not a finding.

## 2. Find the root cause

| Cause | Meaning | Where the fix goes |
|---|---|---|
| Missing | Nothing told the agent | `.factory/project.md` or a learned project skill |
| Present but missed | The rule existed and was ignored | A runnable check, or move the rule to where the task reads it |
| Tool or script gap | A script, command, or check failed | Fix the script or check |
| One-off | Unlikely to recur | Nowhere - say so |

## 3. Fix in priority order

1. **Runnable check first:** turn a repeated mistake or critical rule into a fast test or lint rule
   and list it under `## Rules and their checks` in `.factory/project.md`.
2. **Tighter instruction or learned skill second:** tighten an existing rule before adding a new
   one, or write a short learned skill (`scope: project`, one procedure, at most 40 lines).
3. **Hook only as a last resort:** propose a hook only when a prose rule already failed repeatedly
   or a leak cannot be undone. Keep fixes inside this repository; propose any change to global user
   settings or other projects with exact text and wait for the user's go.

## 4. Verify and report

Test each change where it applies (run the new check on both a failing and a passing input, or
pipe sample payloads into a hook). Report any unchecked change as unchecked.

End with one line per item: **incident, cause, fix, and verification**. If nothing deserves a
setup change, say `"no setup change warranted"`.
