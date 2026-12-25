// The Browser panel keeps its own page, address and console for each project.
import { describe, expect, it } from 'vitest'
import { DEFAULT_PREVIEW_PROJECT, MAX_PREVIEW_VIEWS, PreviewManager, failScript, failText, parseShowArgs } from '../src/shared/preview'

describe('a page that does not load', () => {
  it('says what to do, for each usual reason', () => {
    expect(failText(-102, 'http://localhost:3000/shop')).toEqual({ title: 'Nothing answers at localhost:3000', text: 'Start your app, then press Reload.' })
    expect(failText(-105, 'http://exmaple.test/').title).toBe('There is no page at exmaple.test')
    expect(failText(-312, 'http://localhost:6000/').title).toBe('Browsers do not open port 6000')
    expect(failText(-6, 'file:///a/my%20page.html').text).toBe('/a/my page.html')
    expect(failText(-999, 'not an address').title).toBe('This page did not load')
  })
  it('writes an address as text, never as code', () => {
    expect(failScript(failText(-999, 'http://x/</script><img src=x>'))).not.toContain('</script>')
  })
})

describe('F113 per-project browser state (PreviewManager)', () => {
  it('isolates views, URLs, and console logs per project and preserves backward-compatible defaults', () => {
    const mgr = new PreviewManager<{ id: string }>()
    expect(mgr.active).toBe(DEFAULT_PREVIEW_PROJECT)
    expect(mgr.resolve()).toBe(DEFAULT_PREVIEW_PROJECT)

    mgr.setUrl(undefined, 'http://localhost:3000/')
    expect(mgr.getUrl()).toBe('http://localhost:3000/')

    mgr.setActive('proj-a')
    mgr.setUrl('proj-a', 'http://localhost:4100/plan')
    mgr.setView('proj-a', { id: 'view-a' })
    mgr.pushLog('proj-a', { level: 'error', text: 'boom A', source: 'a.js', line: 10 })

    mgr.setActive('proj-b')
    mgr.setUrl('proj-b', 'http://localhost:5200/app')
    mgr.setView('proj-b', { id: 'view-b' })
    mgr.pushLog('proj-b', { level: 'warn', text: 'warn B', source: 'b.js', line: 3 })

    // Switching projects keeps each project's own URL, view, and console output intact.
    expect(mgr.getUrl('proj-a')).toBe('http://localhost:4100/plan')
    expect(mgr.getUrl('proj-b')).toBe('http://localhost:5200/app')
    expect(mgr.getView('proj-a')).toEqual({ id: 'view-a' })
    expect(mgr.getView('proj-b')).toEqual({ id: 'view-b' })
    expect(mgr.getLogs('proj-a')).toHaveLength(1)
    expect(mgr.getLogs('proj-a')[0].text).toBe('boom A')
    expect(mgr.getLogs('proj-b')).toHaveLength(1)
    expect(mgr.getLogs('proj-b')[0].text).toBe('warn B')

    // Omitting projectId resolves to the active project ('proj-b').
    expect(mgr.getUrl()).toBe('http://localhost:5200/app')
    expect(mgr.getLogs()[0].text).toBe('warn B')

    // Clearing proj-b logs leaves proj-a logs untouched.
    mgr.clearLogs('proj-b')
    expect(mgr.getLogs('proj-b')).toHaveLength(0)
    expect(mgr.getLogs('proj-a')).toHaveLength(1)
  })

  it('evicts the least-recently-used hidden view above MAX_PREVIEW_VIEWS while remembering its URL', () => {
    expect(MAX_PREVIEW_VIEWS).toBe(6)
    const mgr = new PreviewManager<{ name: string }>(MAX_PREVIEW_VIEWS)
    for (let i = 1; i <= 6; i++) {
      const id = `p${i}`
      mgr.setActive(id)
      mgr.setUrl(id, `http://localhost:300${i}/`)
      const evicted = mgr.setView(id, { name: `v${i}` })
      expect(evicted).toEqual([])
    }
    expect(mgr.viewCount()).toBe(6)

    // Touch p1 so p2 becomes the least-recently-used hidden view.
    mgr.touch('p1')
    mgr.setActive('p6')

    // Adding a 7th project evicts p2 (not active p6, not recently touched p1).
    mgr.setUrl('p7', 'http://localhost:3007/')
    const evicted = mgr.setView('p7', { name: 'v7' })
    expect(evicted).toEqual([{ id: 'p2', view: { name: 'v2' } }])
    expect(mgr.viewCount()).toBe(6)
    expect(mgr.getView('p2')).toBeUndefined()
    expect(mgr.getView('p1')).toEqual({ name: 'v1' })
    expect(mgr.getView('p6')).toEqual({ name: 'v6' })
    expect(mgr.getView('p7')).toEqual({ name: 'v7' })
    // The evicted project's URL is still remembered so switching back reloads seamlessly.
    expect(mgr.getUrl('p2')).toBe('http://localhost:3002/')
  })

  it('parses legacy and per-project preview:show arguments cleanly', () => {
    expect(parseShowArgs('')).toEqual({ url: '', projectId: undefined })
    expect(parseShowArgs('http://localhost:3000/app')).toEqual({
      url: 'http://localhost:3000/app',
      projectId: undefined,
    })
    expect(parseShowArgs('/token/preview/3000/')).toEqual({
      url: '/token/preview/3000/',
      projectId: undefined,
    })
    expect(parseShowArgs('proj-abc123')).toEqual({ url: '', projectId: 'proj-abc123' })
    expect(parseShowArgs('http://localhost:3000/', 'proj-abc123')).toEqual({
      url: 'http://localhost:3000/',
      projectId: 'proj-abc123',
    })
  })
})
