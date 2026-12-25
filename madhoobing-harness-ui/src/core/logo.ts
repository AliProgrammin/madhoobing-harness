// The logo that a project already has: the icon file of its web app. It is the best picture of the
// project, because the user made it for that project.
import { createHash } from 'node:crypto'
import { promises as fs } from 'node:fs'
import path from 'node:path'

const NAMES = ['icon.svg', 'favicon.svg', 'icon.png', 'apple-touch-icon.png', 'apple-icon.png', 'favicon.png', 'favicon.ico']
const TYPE: Record<string, string> = { '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' }
/** The folders that hold the icon of a web app. An icon in another folder is part of its content. */
const HOMES = new Set(['public', 'app', 'static', 'assets', 'www', 'src', 'web'])
const SKIP = /^(\..*|node_modules|dist|build|out|coverage|vendor|target|tests?|e2e|docs|examples?|fixtures?)$/
const MAX_DEPTH = 4
const MAX_FOLDERS = 1500
const MAX_BYTES = 200_000
/** The icon that create-next-app puts in each new project says nothing about the project. */
const STARTER = new Set(['c30c7d42707a47a3f4591831641e50dc'])

/** The logo as a data URL, or null. The icon nearest to the top wins, then the sharpest kind. */
export async function projectLogo(dir: string): Promise<string | null> {
  let level = [dir]
  for (let depth = 0, seen = 0; depth <= MAX_DEPTH && level.length; depth++) {
    const next: string[] = []
    const found: string[] = []
    for (const folder of level) {
      if (++seen > MAX_FOLDERS) return null
      const entries = await fs.readdir(folder, { withFileTypes: true }).catch(() => [])
      for (const e of entries) {
        if (e.isDirectory() && !SKIP.test(e.name)) next.push(path.join(folder, e.name))
        else if (e.isFile() && NAMES.includes(e.name) && (depth === 0 || HOMES.has(path.basename(folder)))) found.push(path.join(folder, e.name))
      }
    }
    found.sort((a, b) => NAMES.indexOf(path.basename(a)) - NAMES.indexOf(path.basename(b)) || a.localeCompare(b))
    for (const file of found) {
      const data = await fs.readFile(file).catch(() => null)
      if (!data?.length || data.length > MAX_BYTES || STARTER.has(createHash('md5').update(data).digest('hex'))) continue
      return `data:${TYPE[path.extname(file)]};base64,${data.toString('base64')}`
    }
    level = next.sort()
  }
  return null
}
