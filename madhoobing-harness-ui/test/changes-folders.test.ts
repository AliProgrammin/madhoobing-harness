import { describe, expect, it } from 'vitest'
import { BIG, folderRows } from '../src/renderer/src/editor/folders'

const f = (...paths: string[]) => paths.map((path) => ({ path }))
const show = (rows: ReturnType<typeof folderRows>): string[] => rows.map((r) => '  '.repeat(r.depth) + (r.t === 'dir' ? `${r.name}/ ${r.n}` : (r.f.path.split('/').pop() as string)))

describe('the changed files as folders', () => {
  it('puts folders first and joins a folder that holds only one folder', () => {
    expect(show(folderRows(f('README.md', 'src/a/b/one.ts', 'src/a/b/two.ts', 'docs/x.md'), new Set()))).toEqual([
      'docs/ 1',
      '  x.md',
      'src/a/b/ 2',
      '  one.ts',
      '  two.ts',
      'README.md',
    ])
  })

  it('names a nested folder by its own part of the path', () => {
    expect(show(folderRows(f('src/top.ts', 'src/core/deep/one.ts'), new Set()))).toEqual(['src/ 2', '  core/deep/ 1', '    one.ts', '  top.ts'])
  })

  it('starts a big folder closed, and a turn opens it', () => {
    const many = f(...Array.from({ length: BIG + 1 }, (_, i) => `old/${i}.md`), 'new/a.md')
    expect(folderRows(many, new Set())).toHaveLength(3)
    expect(folderRows(many, new Set(['old']))).toHaveLength(3 + BIG + 1)
    expect(folderRows(many, new Set(['new']))).toHaveLength(2)
  })
})
