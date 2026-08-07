// The app creates projects, so it carries the harness it creates them with: the CLI and
// the templates it copies from. The CLI resolves templates as ../templates from its own
// file, so the layout here mirrors the harness repo rather than flattening it.
import { promises as fs } from 'node:fs'
import path from 'node:path'

const ROOT = path.resolve(import.meta.dirname, '..')
const SOURCE = path.resolve(ROOT, '..', 'madhoob-harness')
const DEST = path.join(ROOT, 'resources', 'harness')

try {
  await fs.rm(DEST, { recursive: true, force: true })
  await fs.mkdir(path.join(DEST, 'bin'), { recursive: true })
  await fs.copyFile(path.join(SOURCE, 'bin', 'factory.mjs'), path.join(DEST, 'bin', 'factory.mjs'))
  await fs.cp(path.join(SOURCE, 'templates'), path.join(DEST, 'templates'), { recursive: true })

  // A quick self-check, because a harness that cannot scaffold is worse than none.
  await fs.access(path.join(DEST, 'templates', 'basic', 'AGENTS.md'))
  await fs.access(path.join(DEST, 'templates', 'basic', '.claude', 'skills'))
  const count = (await fs.readdir(path.join(DEST, 'templates', 'basic', '.claude', 'skills'))).length
  console.log(`embedded the harness: CLI + templates (${count} skills)`)
} catch (err) {
  console.error(`could not embed the harness from ${SOURCE}: ${err.message}`)
  process.exit(1)
}
