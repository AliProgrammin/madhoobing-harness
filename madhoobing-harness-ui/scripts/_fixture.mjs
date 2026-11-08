// A self-made fixture project for the checks that need one open in the app.
//
// The checks used to point at a folder beside the repo (`project9-lxin-lklrg`) that a person
// had to keep alive by hand; it lost its `.factory` once and took the checks down with it. So
// each check now builds its own from the vendored harness: a real harness project in a temp
// dir, with two tickets and four artifacts (two of them images), which is the shape the board
// and the artifacts shelf need to have something to show.
//
// The project's path is unique per fixture, so its herdr session is its own and no two runs
// share one. Call `removeFixture` in the check's cleanup to stop that session and delete the
// temp dir.
import { promises as fs } from 'node:fs'
import { execFileSync } from 'node:child_process'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'

// Two 1x1 PNGs, one red and one blue, so the artifacts shelf has two real images to filter to
// and walk with the arrow keys.
const RED_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
)
const BLUE_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
)

/** Build a fixture project. `root` is the app repo (where the vendored harness lives). Returns
 *  the project path, its name, and the herdr session name the app gives it. */
export async function makeFixture(root = process.cwd()) {
  const parent = await fs.mkdtemp(path.join(os.tmpdir(), 'fx-'))
  const name = 'fx-' + crypto.randomBytes(4).toString('hex')
  const dir = path.join(parent, name)

  execFileSync('node', [path.join(root, 'resources/harness/bin/factory.mjs'), 'create', dir], {
    stdio: 'ignore',
  })

  const cli = path.join(dir, '.factory', 'cli.mjs')
  execFileSync('node', [cli, 'ticket', 'new', 'Fixture ticket one'], { cwd: dir, stdio: 'ignore' })
  execFileSync('node', [cli, 'ticket', 'new', 'Fixture ticket two'], { cwd: dir, stdio: 'ignore' })

  const art = path.join(dir, '.factory', 'artifacts')
  await fs.mkdir(art, { recursive: true })
  await fs.writeFile(path.join(art, 'fixture-shot.png'), RED_PNG)
  await fs.writeFile(path.join(art, 'fixture-shot-2.png'), BLUE_PNG)
  await fs.writeFile(path.join(art, 'fixture-note.md'), '# Fixture note\n\nA note the shelf can show.\n')
  await fs.writeFile(path.join(art, 'fixture-two.md'), '# Fixture two\n\nAnother note.\n')

  // On macOS a temp dir sits under /var, which is a symlink to /private/var. Lavish and herdr
  // report the resolved path, so register the fixture by its real one or an owner match by path
  // prefix fails and a served session reads as "outside any project".
  const real = await fs.realpath(dir)
  return { parent, dir: real, name, session: sessionName(real) }
}

/** The app's session name for a project, as in src/core/session-identity.ts. The checks once
 *  used the bare project name: they read an empty session and stopped one that never ran, so
 *  each run left the app's real session running. */
export function sessionName(real) {
  const hash = crypto.createHash('sha256').update(real).digest('hex').slice(0, 24)
  return `h-${path.basename(real).replace(/[^a-zA-Z0-9._-]/g, '-').slice(0, 40).slice(0, 12)}-${hash}`
}

/** Stop the herdr session the app opened for a project, and delete its session folder. Call it
 *  before the project folder goes: the name comes from the folder's real path. */
export async function stopSession(projectPath) {
  let real = path.resolve(projectPath)
  try { real = await fs.realpath(projectPath) } catch { /* already gone */ }
  const name = sessionName(real)
  try {
    execFileSync('herdr', ['--session', name, 'server', 'stop'], { stdio: 'ignore' })
  } catch {
    /* it may never have started */
  }
  await fs.rm(path.join(os.homedir(), '.config/herdr/sessions', name), { recursive: true, force: true })
}

/** Stop the fixture's herdr session and delete the temp dir. Safe to call more than once. */
export async function removeFixture(fx) {
  if (!fx) return
  try {
    execFileSync('herdr', ['--session', fx.session, 'server', 'stop'], { stdio: 'ignore' })
  } catch {
    /* it may never have started */
  }
  await fs.rm(path.join(os.homedir(), '.config/herdr/sessions', fx.session), {
    recursive: true,
    force: true,
  })
  await fs.rm(fx.parent, { recursive: true, force: true })
}
