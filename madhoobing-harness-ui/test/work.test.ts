// The work of a project as the screens show it, and what a person needs to try a slice.
import { describe, expect, it } from 'vitest'
import { textProof, tryView } from '../src/shared/tryit'
import { workBoard, workGroups, workState, type WorkItem } from '../src/shared/work'

const item = (id: string, lane: WorkItem['lane'], waitingOn = ''): WorkItem => ({ id, title: id, lane, path: `/x/${id}.md`, body: '', waitingOn, changedAt: '' })

describe('the work of a project', () => {
  const work = [item('old', 'done'), item('page', 'building'), item('bank', 'building', 'Which bank?'), item('guide', 'todo'), item('app', 'todo'), item('idea', 'backlog')]

  it('groups the list from what waits for the user to what is done, and leaves out an empty group', () => {
    expect(workGroups(work).map((g) => `${g.label}: ${g.items.map((i) => i.id).join(', ')}`)).toEqual(['Waits for you: bank', 'In progress: page', 'To do: app, guide', 'Later: idea', 'Done: old'])
    expect(workGroups([item('a', 'done')]).map((g) => g.label)).toEqual(['Done'])
  })

  it('puts what waits for the user first on the board, and shows that column only when something waits', () => {
    const columns = (items: WorkItem[]): string[] => workBoard(items).map((c) => `${c.label}: ${c.items.map((i) => i.id).join(', ')}`)
    expect(columns(work)).toEqual(['Waits for you: bank', 'Later: idea', 'To do: app, guide', 'In progress: page', 'Done: old'])
    expect(workState(work[2])).toBe('Waits for you')
    expect(columns([item('a', 'done')])).toEqual(['Later: ', 'To do: ', 'In progress: ', 'Done: a'])
  })
})

describe('Try it', () => {
  it('reads the steps, the examples, the done lines and the evidence of a slice', () => {
    const view = tryView(`# Pay by card

**Status** done - Works.

## How to try it

1. Open the cart.
2. Pay with 4242.

## Acceptance examples

| Given | Then |
|---|---|
| a full cart | paid |

## Done when

- [x] The customer gets a receipt.
- [ ] A refused card says why.

## Evidence

- 2026-12-24 docs/pictures/paid.png - The receipt page
- .harness/state/run.mp4 - The full run
- report.log
- All 12 tests pass.
`)
    expect(view.steps).toBe('1. Open the cart.\n2. Pay with 4242.')
    expect(view.examples).toContain('| a full cart | paid |')
    expect(view.doneWhen).toEqual([{ text: 'The customer gets a receipt.', checked: true }, { text: 'A refused card says why.', checked: false }])
    expect(view.files).toEqual([
      { path: 'docs/pictures/paid.png', kind: 'image', shows: 'The receipt page' },
      { path: '.harness/state/run.mp4', kind: 'video', shows: 'The full run' },
      { path: 'report.log', kind: 'other', shows: '' },
    ])
    expect(view.notes).toEqual(['All 12 tests pass.'])
    expect([textProof('report.log'), textProof('paid.png')]).toEqual([true, false])
  })

  it('is empty for a slice with none of these parts', () => {
    expect(tryView('# Pay\n\n**Status** ready\n')).toEqual({ steps: '', examples: '', doneWhen: [], files: [], notes: [] })
  })
})
