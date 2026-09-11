import { describe, expect, it } from 'vitest'
import { promises as fs } from 'node:fs'
import { execFileSync } from 'node:child_process'
import os from 'node:os'
import path from 'node:path'
import { readProject } from '../src/core/factory'
import { setHost } from '../src/core/host'
import { nodeHost } from './host'

describe('milestone descriptions', () => {
  it('reads full bodies and legacy filenames without changing project files', async () => {
    const host = nodeHost()
    setHost(host)
    const dir = path.join(await fs.mkdtemp(path.join(os.tmpdir(), 'milestones-')), 'app')
    execFileSync(process.execPath, [host.harnessCli, 'create', dir], { stdio: 'ignore' })
    const folder = path.join(dir, '.factory/milestones')
    await fs.mkdir(folder, { recursive: true })
    const docs = {
      'M1.md': '---\nid: M1\ntitle: Studio\n---\n\n## Goal\n\nShip the studio.\n\n## Ships when\n\n- Previews work.\n',
      'M2-legacy.md': '# Legacy release\n\nKeep existing plans.\n',
      'M3.md': '---\nid: M3\ntitle: Empty\n---\n',
    }
    for (const [name, body] of Object.entries(docs)) await fs.writeFile(path.join(folder, name), body)
    const state = await readProject('test', dir)
    expect(state.error).toBeNull()
    expect(state.milestones).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: 'M1', title: 'Studio', body: '## Goal\n\nShip the studio.\n\n## Ships when\n\n- Previews work.' }),
      expect.objectContaining({ id: 'M2', title: 'Legacy release', body: '# Legacy release\n\nKeep existing plans.' }),
      expect.objectContaining({ id: 'M3', body: '' }),
    ]))
    for (const [name, body] of Object.entries(docs)) expect(await fs.readFile(path.join(folder, name), 'utf8')).toBe(body)
  })
})
