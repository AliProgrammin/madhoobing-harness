// The bridge and the hosts agree on the channels. Every call the page can make lands on a
// handler in the core table or on a desktop-only channel that each host answers in its own
// way, so neither host can be missing a channel the page uses.
import { describe, expect, it } from 'vitest'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { makeApi } from '../src/shared/api'
import { handlers } from '../src/core/handlers'
import { setHost } from '../src/core/host'
import { nodeHost } from './host'

setHost(nodeHost())

describe('the bridge table', () => {
  it('names only channels both hosts answer', async () => {
    const called = new Set<string>()
    const api = makeApi(async (ch) => (called.add(ch), { ok: true, data: null as never }), () => () => {}, 'test')
    for (const group of Object.values(api)) {
      if (typeof group !== 'object' || group === null) continue
      for (const fn of Object.values(group)) if (typeof fn === 'function') await (fn as any)('a', 'b', 'c', [])
    }
    expect(called.size).toBe(58)
    const core = new Set(Object.keys(handlers()))
    const rest = [...called].filter((ch) => !core.has(ch))
    expect(rest.length).toBe(17)
    for (const file of ['../src/main/index.ts', '../src/server/index.ts']) {
      const source = await fs.readFile(path.resolve(import.meta.dirname, file), 'utf8')
      expect(rest.filter((ch) => !source.includes(`'${ch}'`)), `${file} does not answer`).toEqual([])
    }
  })
})
