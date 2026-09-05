import { describe, expect, it, beforeAll } from 'vitest'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { office } from '../src/core/files'

// Word and Excel files are converted in the main process, on demand, and the result is
// kept by path and mtime: a second look at an unchanged file does not convert again.
let root: string
beforeAll(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), 'harness-office-'))
  for (const f of ['note.docx', 'costs.xlsx']) await fs.copyFile(path.join(__dirname, 'fixtures', f), path.join(root, f))
})

describe('office', () => {
  it('turns a docx into html, with a script in the text kept as text', async () => {
    const doc = await office(root, 'note.docx')
    expect(doc.kind).toBe('docx')
    if (doc.kind !== 'docx') return
    expect(doc.html).toContain('<h1>Release note</h1>')
    expect(doc.html).toContain('<p>The build is green.</p>')
    expect(doc.html).toContain('&lt;script&gt;')
    expect(doc.html).not.toContain('<script>')
  })
  it('turns an xlsx into rows per sheet, every cell as text', async () => {
    const doc = await office(root, 'costs.xlsx')
    expect(doc.kind).toBe('xlsx')
    if (doc.kind !== 'xlsx') return
    expect(doc.sheets.map((s) => s.name)).toEqual(['Costs', 'Long'])
    expect(doc.sheets[0].rows).toEqual([['Item', 'Amount'], ['Coffee', '3.5'], ['Tea', '2']])
    expect(doc.sheets[1].rows).toHaveLength(600)
    expect(doc.sheets[1].rows[599]).toEqual(['row 600', '600'])
  })
  it('answers from the cache until the file changes', async () => {
    const first = await office(root, 'costs.xlsx')
    expect(await office(root, 'costs.xlsx')).toBe(first)
    const later = new Date(Date.now() + 5000)
    await fs.utimes(path.join(root, 'costs.xlsx'), later, later)
    const second = await office(root, 'costs.xlsx')
    expect(second).not.toBe(first)
    expect(second).toEqual(first)
  })
  it('refuses a file it cannot convert and a path outside the project', async () => {
    await fs.writeFile(path.join(root, 'plain.txt'), 'x')
    await expect(office(root, 'plain.txt')).rejects.toThrow('No converter')
    await expect(office(root, '../outside.docx')).rejects.toThrow('outside')
  })
})
