---
id: F034
title: an in-app viewer for text, JSON, code, PDF and Office files
milestone: M7
blocked-by: []
waiting-on:
owner: agent
session: 7cf26407-fe68-4be0-aef0-d66fa79a6cd5
---

## Goal

An artifact opens inside the app in a viewer that fits its format, and the viewer costs nothing until a file of that format is opened.

## Done when

- [x] Text: `.md` renders as markdown, `.json` is pretty-printed, `.txt` and code files render in monospace with line numbers. Text arrives through the existing `files:read` channel.
- [x] PDF: a `.pdf` renders in the pane through Chromium's built-in PDF viewer, with no new dependency.
- [x] Office: `.docx` renders as HTML and `.xlsx` renders as tables, one tab per sheet. The conversion runs in the main process on demand, its library loads by dynamic import the first time it is needed, and the result is cached by path and mtime.
- [x] The renderer bundle grows by less than 50 KB gzipped for this ticket, measured with the build output before and after. No office or PDF library ships in the renderer bundle.
- [x] Markdown from a project is sanitised before it is injected, proved by a test with a script tag in the file.
- [x] A format with no viewer shows the file name, size and an `Open elsewhere` button, as today.
- [x] `npx vitest run` green, and the `check` scripts green.

## Notes

The user's words: a viewer for some things, text (md, txt, json, code), PDF, and Office (docx, xlsx), done in an optimised way that is not heavy on resources. Today only markdown renders (`marked`), images and video open in a lightbox, and everything else says `has no viewer yet`. Nothing for PDF, docx or xlsx is installed. The renderer CSP in `src/renderer/index.html` allows `file:` for images and media only, so the PDF and office paths need a CSP change or a main-process channel. Candidate libraries: `mammoth` for docx, `xlsx` for xlsx, both main-process only.

## Checks

- 2026-09-05 green: cd madhoobing-harness-ui && npx vitest run, cd madhoobing-harness-ui && npm run typecheck, cd madhoobing-harness-ui && npm run build, renderer bundle gzip 233459 -> 252817 bytes, +19.4 KB

## Evidence

- 2026-09-05 .factory/artifacts/F034-viewer-pdf-visible.png - the PDF pane on a visible screen: Chromium toolbar, thumbnail and page (local only)
- 2026-09-05 .factory/artifacts/F034-viewer-docx.png (local only)
- 2026-09-05 .factory/artifacts/F034-viewer-md.png (local only)
- 2026-09-05 .factory/artifacts/F034-viewer-pdf.png (local only)
- 2026-09-05 .factory/artifacts/F034-viewer-xlsx.png (local only)

## Commits

- 65f6f40 board: M7 approved, F033 F034 F036 C006 in progress
- 1233512 F034: an artifact opens in a viewer that fits its format
