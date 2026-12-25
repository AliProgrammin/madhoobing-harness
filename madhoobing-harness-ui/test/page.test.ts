// The files that a Markdown page names, and the settings of the terminal.
import { describe, expect, it, vi } from 'vitest'
import { plainConfig } from '../src/core/terminal'
import { pathFrom } from '../src/renderer/src/editor/Page'

vi.mock('node-pty', () => ({ spawn: vi.fn() }))

describe('a picture or a link of a Markdown page', () => {
  it('starts at the folder of the file, or at the project', () => {
    expect(pathFrom('docs/guide/start.md', 'shot.png')).toBe('docs/guide/shot.png')
    expect(pathFrom('docs/guide/start.md', '../img/my%20shot.png?raw=1#top')).toBe('docs/img/my shot.png')
    expect(pathFrom('docs/guide/start.md', '/README.md')).toBe('README.md')
    expect(pathFrom('README.md', './docs/100%.md')).toBe('docs/100%.md')
  })
  it('is no file of the project when it is a web address, a heading or outside', () => {
    for (const to of ['https://example.com/a.png', '//cdn/a.png', 'mailto:a@b.c', 'data:image/png;base64,AA', '#start', '', '../../a.md'])
      expect(pathFrom('docs/a.md', to), to).toBeNull()
  })
})

describe('the settings of the terminal', () => {
  it('keeps the settings of the user, and hides the second list of projects', () => {
    const plain = plainConfig('[theme]\nname = "terminal"\n\n[ui]\nmobile_width_threshold = 70\nmouse = true\n')
    for (const line of ['name = "terminal"', 'mouse = true', 'sidebar_collapsed_mode = "hidden"']) expect(plain).toContain(line)
    expect(plain.match(/mobile_width_threshold/g)).toHaveLength(1)
    expect(plain.match(/^\[ui\]$/gm)).toHaveLength(1)
  })
  it('works with no settings of the user', () => {
    expect(plainConfig('')).toMatch(/^\s*\[ui\]\nsidebar_start_collapsed = true\n/)
  })
})
