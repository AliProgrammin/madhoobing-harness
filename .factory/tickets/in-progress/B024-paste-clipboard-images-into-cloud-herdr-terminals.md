---
id: B024
title: Paste clipboard images into cloud Herdr terminals
milestone:
blocked-by: []
waiting-on:
owner: agent
session: 01a08058-9520-7f61-a7c4-471f7806ae59
---

## Goal

A user can paste a PNG, JPEG, GIF, or WebP image into a Herdr terminal in the cloud Harness.

## Done when

- [ ] A real browser clipboard image is saved under the selected project's `.factory/artifacts/pasted` folder.
- [ ] The terminal prompt receives the saved image path once and retains normal text paste behavior.
- [ ] The cloud Harness runs the corrected build, and a browser check passes against the deployed site.

## Notes

Reproduce the failure through the browser clipboard before the source change.
Preserve desktop image paste and drop behavior.
