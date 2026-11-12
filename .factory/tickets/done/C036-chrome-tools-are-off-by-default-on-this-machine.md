---
id: C036
title: Chrome tools are off by default on this machine
milestone: M18
blocked-by: []
waiting-on:
owner: agent
session: 347d217e-32f5-48a6-a14c-c71a3d825e4e
---

## Goal

A new Claude Code session does not load the Chrome tools and instructions unless the user starts it with `claude --chrome`.

## Done when

- [ ] `claudeInChromeDefaultEnabled` is false in `~/.claude.json` and `~/.claude-work/.claude.json`. Each file keeps valid JSON and every other key.
- [ ] A backup of each file from before the edit exists beside it.

## Notes

- Approved in the plan of 2026-11-12, step 1. Transcripts show no completed Chrome tool call in 10.7 GB of sessions.

## Checks

- 2026-11-12 green: python3 json check: claudeInChromeDefaultEnabled false in ~/.claude.json and ~/.claude-work/.claude.json, 90 and 85 keys kept, backups written, value held after 8 s
