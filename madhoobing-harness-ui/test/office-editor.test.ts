// The Office view: which files open in the editor, what the app gives its server, and what the chat gets.
import { afterEach, beforeEach, expect, it } from 'vitest'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { setHost } from '../src/core/host'
import { available, open } from '../src/core/office'
import { askMessage, officeMessage } from '../src/shared/office'
import { nodeHost, sent } from './host'

// A stand-in for the editor: it answers as the real one does, and it writes down what it was told.
const SERVER = `import fs from 'node:fs'
const log = process.env.AIWS_WORK + '.log'
process.on('message', (m) => {
  fs.appendFileSync(log, JSON.stringify(m) + '\\n')
  if (m.folders) process.send({ folders: m.folders.length })
  if (m.end) process.exit(0)
})
process.on('disconnect', () => process.exit(0))
fs.appendFileSync(log, JSON.stringify({ start: process.env.AIWS_EMBED, port: process.env.PORT }) + '\\n')
process.send({ ready: true, port: 4567, key: 'k1' })
`
let root: string
let user: string
const project = (name: string) => {
  const dir = path.join(root, name)
  mkdirSync(dir, { recursive: true })
  writeFileSync(path.join(dir, 'a.pptx'), 'x')
  return { id: name, name, path: dir, addedAt: 0 }
}
const told = () => readFileSync(path.join(user, 'office/work.log'), 'utf8').trim().split('\n').map((l) => JSON.parse(l))

beforeEach(() => {
  root = realpathSync(mkdtempSync(path.join(os.tmpdir(), "office's ")))
  const built = path.join(root, 'built')
  mkdirSync(built)
  writeFileSync(path.join(built, 'server.mjs'), SERVER)
  writeFileSync(path.join(built, 'office.mjs'), 'console.log(process.argv.slice(2).join("|"), process.env.AIWS_WORK)')
  const host = { ...nodeHost(), office: built }
  user = host.userData
  setHost(host)
})
afterEach(() => {
  sent.length = 0
})

it('starts one server, and names a folder only when a file of it opens', async () => {
  const one = project('one'), two = project('two')
  const [a, b] = await Promise.all([open(one, 'a.pptx'), open(one, 'a.pptx')])
  expect(a.url).toBe(`http://127.0.0.1:4567/?key=k1&file=${encodeURIComponent(path.join(one.path, 'a.pptx'))}`)
  expect(b.url).toBe(a.url)
  await open(two, 'a.pptx')
  expect(told()).toEqual([{ start: '1', port: '0' }, { folders: [one.path] }, { folders: [one.path, two.path] }])
  // The tool that the agent gets: a path with a space and a quote runs, and it shares the notes of the server.
  expect(execFileSync('/bin/sh', ['-c', `${a.tool} look "my deck.pptx"`], { encoding: 'utf8' }).trim()).toBe(`look|my deck.pptx ${path.join(user, 'office/work')}`)
})

it('refuses a file outside the project, a link to one, and another kind of file', async () => {
  const one = project('three'), other = project('four')
  symlinkSync(path.join(other.path, 'a.pptx'), path.join(one.path, 'link.pptx'))
  await expect(open(one, '../four/a.pptx')).rejects.toThrow('outside the project')
  await expect(open(one, 'link.pptx')).rejects.toThrow('outside the project')
  await expect(open(one, 'notes.md')).rejects.toThrow('cannot open')
})

it('says that there is no editor in an app without the built copy', async () => {
  setHost({ ...nodeHost(), office: path.join(root, 'none') })
  expect(available()).toBe(false)
  await expect(open(project('five'), 'a.pptx')).rejects.toThrow('no Office editor')
})

it('takes only whole messages of the page', () => {
  expect(officeMessage({ source: 'office', type: 'ask', file: '/a', label: 'A', where: 'w', text: ' ' })).toBeNull()
  expect(officeMessage({ source: 'office', type: 'ask', file: '/a', label: 'A', text: 'do' })).toBeNull()
  expect(officeMessage({ type: 'ready' })).toBeNull()
  expect(officeMessage('ready')).toBeNull()
  expect(officeMessage({ source: 'office', type: 'focus' })).toMatchObject({ type: 'focus' })
})

it('writes a message that a person can read and an agent can use', () => {
  const text = askMessage({ file: '/p/docs/Plan 2.pptx', label: 'Chart on slide 1', where: 'Slide 1 (slide id 256), chart (shape id 3)', text: 'sort this\n' }, '"/d/office"')
  expect(text.split('\n')[0]).toBe('Chart on slide 1 in Plan 2.pptx: sort this')
  expect(text).toContain('File: /p/docs/Plan 2.pptx\nPart: Slide 1 (slide id 256), chart (shape id 3)\n')
  expect(text).toContain('no slice, no plan, no commit')
  expect(text).toMatch(/Tool: "\/d\/office" help$/)
})
