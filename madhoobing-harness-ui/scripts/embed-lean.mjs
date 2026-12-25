// Put a clean copy of the lean harness in resources/lean. The app creates new projects from it.
// The copy comes from the installer of the lean template, so it holds no memory, slices or
// settings of the template itself. HARNESS_LEAN_SOURCE names another template folder.
import { execFileSync } from 'node:child_process'
import { existsSync, promises as fs } from 'node:fs'
import path from 'node:path'

const root = path.resolve(import.meta.dirname, '..')
const source = process.env.HARNESS_LEAN_SOURCE || path.resolve(root, '../../../Harness Studies/Harness-Features')
const bundle = path.join(root, 'resources', 'lean')
const installer = path.join(source, '.harness', 'install.mjs')

if (existsSync(installer)) {
  const fresh = `${bundle}-new`
  await fs.rm(fresh, { recursive: true, force: true })
  execFileSync(process.execPath, [installer, fresh], { stdio: 'pipe' })
  // Setup made these for a real project. The bundle is only a source.
  for (const name of ['.harness/state', '.harness/local', '.claude/skills', '.agents', 'README.md', '.gitignore']) await fs.rm(path.join(fresh, name), { recursive: true, force: true })
  await fs.rm(bundle, { recursive: true, force: true })
  await fs.rename(fresh, bundle)
} else {
  console.log('using the vendored lean harness (no template folder to refresh from)')
}

await fs.access(path.join(bundle, '.harness', 'install.mjs'))
console.log('embedded the lean harness')
