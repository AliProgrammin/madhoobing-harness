---
id: F025
title: ORBIT-8: settings page project picker and the token list show the project
milestone: M7
blocked-by: [F023]
waiting-on:
owner: agent
---

## Goal

On the settings page, a person minting a token can pick a project of the chosen workspace, or the whole workspace, and the token list shows the project.

## Done when

- [ ] `server/api-tokens.ts` `createApiToken` accepts `projectId` (nullish), refuses a project the caller cannot access, and records it in the audit metadata.
- [ ] `components/settings/create-token-dialog.tsx` shows a Project select under the Workspace select, with "Whole workspace" as the default and the projects of the chosen workspace as options. Choosing "All my workspaces" hides the project select. The help text says what a project pin does.
- [ ] `app/(app)/settings/tokens/page.tsx` loads the projects of the user's workspaces (id, key, name, workspaceId) and passes them to the dialog.
- [ ] `components/settings/api-token-list.tsx` shows the project key next to the workspace key when a token is pinned to a project.
- [ ] `npm run typecheck`, `npx eslint` on the touched files and `npm run build` are green, and the page renders on a local run.

## Notes

Keep the dialog's existing structure and copy. One new state value, one new select.

## Checks

- 2026-09-03 green: npm run typecheck, npx eslint on the touched files
- 2026-09-03 green: npm run build with NEXT_PUBLIC_APP_URL=http://localhost:3200 (exit 0), playwright-cli: signed in as alice, minted a token with Project = Engineering (ENG) through the dialog; the list shows MAIN / ENG and the row has projectId

## Commits

- 60d4581 feat(tokens): project picker when minting a token, project shown in the list (F025, ORBIT-8)
- aaac287 fix(tokens): keep the workspace / project badge on one line (F025, ORBIT-8)

## Evidence

- 2026-09-03 .factory/artifacts/F025-token-dialog-eng-selected.png (local only)
- 2026-09-03 .factory/artifacts/F025-token-dialog-project-picker.png (local only)
- 2026-09-03 .factory/artifacts/F025-token-list-project.png (local only)
