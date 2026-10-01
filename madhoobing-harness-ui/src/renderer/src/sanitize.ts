// Html from a project file is input. Before the page injects it, anything that runs, reaches
// out, or restyles the app is removed. Markdown and Word both come through here.
import DOMPurify from 'dompurify'
import { marked } from 'marked'

export function clean(html: string): string {
  return DOMPurify.sanitize(html, { USE_PROFILES: { html: true }, FORBID_TAGS: ['style', 'form'], FORBID_ATTR: ['style'] })
}

export function markdown(text: string): string {
  return clean(marked.parse(text, { async: false }) as string)
}
