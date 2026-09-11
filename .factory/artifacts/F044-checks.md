# F044 checks

The milestone filter uses checkboxes. Selected IDs combine with OR, so a ticket appears once if it belongs to any selected milestone.
No milestone combines with named milestones. An empty selection shows all tickets.
Each selected milestone keeps its own expandable description. Selections remain separate for each project during the app session.

## Commands

- `npm run typecheck`: exit 0.
- `npm test`: exit 0, 93 tests pass.
- `npm run build`: exit 0, desktop and web builds pass.
- `npm run check:milestones`: exit 0. The built web host passes the multi-selection browser journey.
- `git diff --check`: exit 0.

The build retains the existing warning about chunks larger than 500 kB.
The existing test-environment terminal limitation from F043 remains outside this change.

## Browser proof

M13 and M14 together show five unique tickets, with column counts 1, 1, 1, and 2.
The check covers both descriptions, legacy files, missing files, No milestone, clear, and tab restoration.
The component test also covers project switching, unchecking an item, and stale milestone IDs.
Both screenshots were opened and checked. The checklist and descriptions fit the narrow viewport without horizontal overflow.

## Delivery

No ticket migration, cloud deployment, or running app replacement took place.
