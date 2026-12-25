// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { clean, markdown, markdownPage } from '../src/renderer/src/sanitize'

// A markdown or Word file in a project is written by an agent or copied from anywhere. What
// it carries must not run in the app.
describe('clean', () => {
  it('drops a script tag and keeps the text around it', () => {
    const html = clean('<p>Hello</p><script>alert(1)</script><p>World</p>')
    expect(html).not.toContain('<script')
    expect(html).not.toContain('alert')
    expect(html).toContain('<p>Hello</p>')
    expect(html).toContain('<p>World</p>')
  })
  it('drops event handlers, javascript urls and style', () => {
    const html = clean('<img src=x onerror="alert(1)"><a href="javascript:alert(1)">x</a><style>body{display:none}</style><b style="position:fixed">y</b>')
    expect(html).not.toMatch(/onerror|javascript:|<style|style=/)
    expect(html).toContain('<b>y</b>')
  })
})

describe('markdown', () => {
  it('renders markdown and drops a script written into it', () => {
    const html = markdown('# Title\n\nA line.\n\n<script>alert(1)</script>\n\n- one')
    expect(html).toContain('<h1>Title</h1>')
    expect(html).toContain('<li>one</li>')
    expect(html).not.toContain('<script')
  })
})

// F162: a slice file opens in Files as a page. Its YAML header is a block of code, so the page
// does not show the fields as one heading.
describe('markdownPage', () => {
  it('shows the header of a slice as code and the parts as headings', () => {
    const html = markdownPage('---\nid: F002\ntitle: Download a PDF\n---\n\n## Goal\n\nA customer downloads a PDF.\n')
    expect(html).toContain('<pre><code class="language-yaml">id: F002\ntitle: Download a PDF\n</code></pre>')
    expect(html).toContain('<h2>Goal</h2>')
    expect(html).not.toContain('<hr>')
  })

  it('leaves a file with no header as it is', () => {
    expect(markdownPage('# Title\n\n---\n\nText')).toBe(markdown('# Title\n\n---\n\nText'))
  })
})
