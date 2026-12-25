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

/** A Markdown file as a page. The YAML header of a slice or a ticket (between the two `---`
 *  lines at the top) shows as a block of code, not as one run of bold text. */
export function markdownPage(text: string): string {
  const head = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(text)
  if (!head) return markdown(text)
  const fence = '```'
  return markdown(`${fence}yaml\n${head[1]}\n${fence}\n${text.slice(head[0].length)}`)
}
