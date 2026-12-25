// A Markdown file as a page. Its pictures and its links are files of the project: a picture shows, and
// a link opens the file in the editor.
import { useEffect, useMemo, useState } from 'react'
import { markdownPage } from '../sanitize'
import { textOf, openFile, warn, type Doc, type Session } from './model'

/** A web address, an address of this page or a data address: not a file of the project. */
const ELSEWHERE = /^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i

/** The project path of an address that is written in the file `from`: `../a.png` starts at the folder
 *  of the file, and `/a.png` at the project. Null when it is no file of the project. */
export function pathFrom(from: string, address: string): string | null {
  if (!address || ELSEWHERE.test(address)) return null
  let clean = address.replace(/[?#].*$/, '')
  try {
    clean = decodeURIComponent(clean)
  } catch {
    /* a plain % in a name */
  }
  const parts = clean.startsWith('/') ? [] : from.split('/').slice(0, -1)
  for (const part of clean.split('/')) {
    if (!part || part === '.') continue
    if (part !== '..') parts.push(part)
    else if (parts.pop() === undefined) return null
  }
  return parts.join('/') || null
}

export function Page({ s, doc }: { s: Session; doc: Doc }): React.JSX.Element {
  const text = doc.state ? textOf(doc.state) : doc.saved.sliceString(0, doc.saved.length, doc.eol)
  const [urls, setUrls] = useState<Record<string, string>>({})
  const page = useMemo(() => {
    const body = new DOMParser().parseFromString(markdownPage(text), 'text/html').body
    const pictures = [...body.querySelectorAll('img')].flatMap((img) => {
      const path = pathFrom(doc.path, img.getAttribute('src') ?? '')
      return path ? [{ img, path }] : []
    })
    return { body, pictures }
  }, [text, doc.path])

  const wanted = [...new Set(page.pictures.map((p) => p.path))].join('\n')
  useEffect(() => {
    let live = true
    for (const path of wanted.split('\n').filter(Boolean))
      void window.harness.files.read(s.id, path).then((r) => {
        if (live && r.ok) setUrls((all) => ({ ...all, [path]: r.data.url }))
      })
    return () => {
      live = false
    }
  }, [s.id, wanted])

  // One object for one text: React writes the page again only when it changes.
  const html = useMemo(() => {
    for (const { img, path } of page.pictures) {
      if (urls[path]) img.setAttribute('src', urls[path])
      else img.removeAttribute('src')
    }
    return { __html: page.body.innerHTML }
  }, [page, urls])

  const follow = (e: React.MouseEvent): void => {
    const link = e.target instanceof Element ? e.target.closest('a') : null
    const to = link?.getAttribute('href') ?? ''
    if (!to || (ELSEWHERE.test(to) && !to.startsWith('#'))) return
    e.preventDefault()
    if (to.startsWith('#')) {
      const name = decodeURIComponent(to.slice(1)).toLowerCase()
      const heading = [...e.currentTarget.querySelectorAll('h1,h2,h3,h4,h5,h6')].find((h) => slug(h.textContent ?? '') === name)
      return heading?.scrollIntoView({ block: 'start' })
    }
    const path = pathFrom(doc.path, to)
    if (!path) return warn('This link goes out of the project.')
    void openFile(s, path, { loose: true })
  }

  return (
    <div className="g-state scroll md-page">
      <div className="doc" onClick={follow} dangerouslySetInnerHTML={html} />
    </div>
  )
}

/** The address of a heading, as GitHub makes it. */
const slug = (heading: string): string =>
  heading.trim().toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s/g, '-')
