// @vitest-environment jsdom
// A save takes a moment, and the person goes on typing in it. No typed word may count as saved before it is
// on the disk, and our own write is not a change by another program.
import { EditorState, Text } from '@codemirror/state'
import { beforeEach, expect, it } from 'vitest'
import { save, session, type Doc } from '../src/renderer/src/editor/model'

const ok = <T,>(data: T) => ({ ok: true as const, data })
let disk: { text: string; stamp: number }
/** Each write waits here until the test lets it go. */
let writes: (() => void)[]
const soon = () => new Promise((r) => setTimeout(r, 5))

beforeEach(() => {
  disk = { text: 'pens\n', stamp: 1 }
  writes = []
  ;(window as any).harness = {
    files: {
      stamps: async () => ok({ 'a.txt': disk.stamp }),
      write: (_id: string, _path: string, text: string) =>
        new Promise((done) => writes.push(() => { disk = { text, stamp: disk.stamp + 1 }; done(ok(true)) })),
    },
    git: { changes: async () => ({ ok: false, error: 'no Git here' }) },
  }
})

function open(id: string): Doc {
  const saved = Text.of(['pens', ''])
  const d = { path: 'a.txt', name: 'a.txt', text: true, editable: true, saved, stamp: 1, eol: '\n', state: EditorState.create({ doc: saved }), dirty: false, notice: null } as unknown as Doc
  session(id).docs.set('a.txt', d)
  return d
}
const type = (d: Doc, insert: string) => { d.state = d.state!.update({ changes: { from: 0, insert } }).state; d.dirty = true }

it('keeps a word that came while the file was written as not saved', async () => {
  const d = open('typing')
  type(d, 'red ')
  const first = save(session('typing'), 'a.txt')
  await soon()
  type(d, 'two ')
  writes[0]()
  await first
  expect([disk.text, d.dirty, d.notice]).toEqual(['red pens\n', true, null])
})

it('saves two times in a row with no word about another program', async () => {
  const d = open('twice')
  type(d, 'red ')
  const first = save(session('twice'), 'a.txt')
  await soon()
  type(d, 'two ')
  writes[0]()
  // The first write is on the disk, and the app did not hear it yet.
  const second = save(session('twice'), 'a.txt')
  await first
  await soon()
  writes[1]()
  await second
  expect([disk.text, d.dirty, d.notice]).toEqual(['two red pens\n', false, null])
})
