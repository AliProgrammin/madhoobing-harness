// The app creates projects, so it carries the harness it creates them with: the CLI and
// the templates it copies from. The CLI resolves templates as ../templates from its own
// file, so the layout here mirrors the harness repo rather than flattening it.
import { promises as fs } from 'node:fs'
import path from 'node:path'

const ROOT = path.resolve(import.meta.dirname, '..')
const SOURCE = path.resolve(ROOT, '..', 'madhoob-harness')
const DEST = path.join(ROOT, 'resources', 'harness')

// The harness is vendored into resources/ and committed, so a clone of this repo alone
// still builds. When the harness repo is checked out beside it, this refreshes the copy.
try {
  await fs.access(path.join(SOURCE, 'bin', 'factory.mjs'))
} catch {
  const vendored = path.join(DEST, 'templates', 'basic', 'AGENTS.md')
  await fs.access(vendored).catch(() => {
    console.error(`No harness at ${SOURCE} and none vendored in resources/. Clone`)
    console.error('AliProgrammin/madhoob-harness next to this repo and build again.')
    process.exit(1)
  })
  console.log('using the vendored harness (no sibling checkout to refresh from)')
  process.exit(0)
}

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
