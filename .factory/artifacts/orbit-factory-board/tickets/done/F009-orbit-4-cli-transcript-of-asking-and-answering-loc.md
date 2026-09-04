---
id: F009
title: ORBIT-4: CLI transcript of asking and answering (local run)
milestone: M3
blocked-by: []
waiting-on:
owner: agent
---

## Goal

A committed CLI transcript on a local run shows an agent asking a question, seeing it come back in `issue.comments`, and answering it; the file carries the harness ticket id.

## Done when

- [ ] On a local dev run, `orbit issue.comment --key <KEY> --body "..." --kind QUESTION`, `orbit issue.comments --key <KEY>` shows kind/question and no answeredAt, and `orbit issue.answer --commentId <id>` succeeds; a second `issue.comments` shows answeredAt set.
- [ ] Also attempt `orbit issue.answer` on a TEXT comment and capture the refusal.
- [ ] Transcript saved under `.factory/artifacts/` with this ticket id (F009) in the filename.

## Notes

- Evidence location: `.factory/artifacts/F009-*.txt` (or similar).
- `.factory/` is not committed (task rule), so the artifact is runtime/local proof only.

## Evidence

- 2026-09-03 .factory/artifacts/F009-orbit4-question-answer-transcript.md - Local CLI run: ask QUESTION, list (answeredAt null), answer (ok), list (answeredAt set), TEXT answer refused.
