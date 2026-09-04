---
id: F030
title: ORBIT-10: comments, issues and attachments created through a labelled token store the label, queries return it, every author renderer shows it with an agent mark
milestone: M9
blocked-by: [F029]
waiting-on:
owner: agent
---

## Goal

A comment, an issue or an attachment created through a labelled token stores the label, every query returns it, and every place that renders an author shows the label with a small agent mark instead of the human's name.

## Done when

- [ ] `addComment` and `createIssue` in `server/issues.ts`, `addPageComment` in `server/pages.ts` and `createAttachmentForUser` in `lib/attachments-core.ts` store `agentLabel()` on the new row: `authorLabel`, `reporterLabel`, `authorLabel`, `uploaderLabel`. A cookie session or an unlabelled token stores null.
- [ ] Queries return the label: `listIssueComments` adds `authorLabel`; `getIssue` and the issue summaries add `reporterLabel`; `listAttachments` in `lib/queries/attachments.ts` adds `uploaderLabel`; `listPageComments` in `lib/queries/pages.ts` adds `authorLabel`.
- [ ] A shared `AuthorName` component in `components/author-name.tsx` renders the label with a small Bot icon and an accessible "agent" text when a label exists, else the human's name. It is used by `components/issues/issue-comments.tsx`, the reporter field in `components/issues/issue-detail.tsx`, `components/attachments/attachment-list.tsx`, `components/wiki/page-comments.tsx` and `components/ai/renderers/issue-card.tsx`.
- [ ] The loaders pass the label: `app/(app)/issues/[key]/page.tsx` selects `authorLabel` on comments, `reporterLabel` on the issue and `uploaderLabel` on attachments; `app/(app)/wiki/[spaceKey]/[pageId]/page.tsx` passes `authorLabel` on page comments.
- [ ] `npm run typecheck`, `npx eslint` on the touched files, `npm run actions:check` and `npm run build` are green.

## Notes

The label is written once at creation and never edited: no action takes it as input. The activity feed and notifications keep the human actor; they are parked, not changed.

## Checks

- 2026-09-03 green: npm run typecheck, npx eslint on the touched files, npm run actions:check (69 actions, 0 warnings)

## Commits

- 2da851a feat(agent-label): records made through a labelled token store the label, queries return it, authors render it with an agent mark (F030, ORBIT-10)
