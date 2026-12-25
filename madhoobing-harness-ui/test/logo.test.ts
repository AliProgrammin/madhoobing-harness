// The picture of a project: its own logo, else an object that no other project has.
import { describe, expect, it } from 'vitest'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { projectLogo } from '../src/core/logo'
import { objectsOf } from '../src/shared/objects'

const put = async (dir: string, rel: string, text: string): Promise<void> => {
  await fs.mkdir(path.dirname(path.join(dir, rel)), { recursive: true })
  await fs.writeFile(path.join(dir, rel), text)
}
const read = (url: string | null): string => Buffer.from(String(url).split(',')[1], 'base64').toString()

describe('the picture of a project', () => {
  it('uses the icon of the web app, and no icon of a library or of the content', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'logo-'))
    await put(dir, 'node_modules/x/public/favicon.svg', '<svg>library</svg>')
    await put(dir, 'content/shapes/icon.svg', '<svg>content</svg>')
    expect(await projectLogo(dir)).toBeNull()
    await put(dir, 'apps/web/public/favicon.ico', 'ico')
    await put(dir, 'apps/web/public/favicon.svg', '<svg>shop</svg>')
    const url = await projectLogo(dir)
    expect(url).toMatch(/^data:image\/svg\+xml;base64,/)
    expect(read(url)).toBe('<svg>shop</svg>')
  })

  it('gives each project its own object, and a new project changes no other one', () => {
    const projects = Array.from({ length: 40 }, (_, i) => ({ id: `project-${i}`, addedAt: i }))
    const all = objectsOf(projects, 48)
    expect(new Set(Object.values(all)).size).toBe(40)
    const before = objectsOf(projects.slice(0, 39), 48)
    expect(all).toMatchObject(before)
    expect(objectsOf([...projects].reverse(), 48)).toEqual(all)
    // More projects than objects: some share one.
    expect(Object.keys(objectsOf(projects, 8))).toHaveLength(40)
  })
})
