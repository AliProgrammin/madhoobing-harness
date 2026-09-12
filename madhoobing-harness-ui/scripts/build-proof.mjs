// Reuse a web build only while its inputs, outputs and build environment still match.
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'

const root = path.resolve(import.meta.dirname, '..')
const digest = (value) => crypto.createHash('sha256').update(value).digest('hex')

export function treeHash(root, paths) {
  const hash = crypto.createHash('sha256')
  function visit(rel) {
    const file = path.join(root, rel)
    hash.update(rel).update('\0')
    if (!fs.existsSync(file)) { hash.update('missing\0'); return }
    if (fs.statSync(file).isDirectory()) {
      for (const name of fs.readdirSync(file).sort()) visit(path.join(rel, name))
    } else hash.update(fs.readFileSync(file)).update('\0')
  }
  for (const rel of [...paths].sort()) visit(rel)
  return hash.digest('hex')
}

export function inputs(root, env = process.env) {
  const files = ['src', 'resources/harness', 'package.json', 'package-lock.json', 'node_modules/.package-lock.json',
    'vite.web.config.ts', 'vite.server.config.ts', 'scripts/build-proof.mjs',
    ...fs.readdirSync(root).filter((f) => /^tsconfig.*\.json$/.test(f) || /^\.env(?:\.|$)/.test(f))]
  // Only hashes go into the receipt. Never store environment or dotenv values.
  const environment = Object.fromEntries(Object.keys(env).filter((k) => k.startsWith('VITE_') || k === 'NODE_ENV').sort().map((k) => [k, env[k]]))
  return { source: treeHash(root, files), environment: digest(JSON.stringify(environment)),
    runtime: `${process.version}/${process.platform}/${process.arch}` }
}

export function proof(root, action) {
  const file = path.join(root, 'out/web-build-proof.json')
  const pending = path.join(root, 'out/web-build-inputs.json')
  const current = inputs(root)
  if (action === 'start') {
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.rmSync(file, { force: true })
    fs.writeFileSync(pending, JSON.stringify(current))
    return
  }
  const expected = JSON.parse(fs.readFileSync(action === 'finish' ? pending : file, 'utf8'))
  if (JSON.stringify(action === 'finish' ? expected : expected.inputs) !== JSON.stringify(current))
    throw new Error('Web build inputs changed. Run npm run build:web before this check.')
  for (const rel of ['out/web/web.html', 'out/server/index.mjs'])
    if (!fs.existsSync(path.join(root, rel))) throw new Error(`Missing ${rel}. Run npm run build:web.`)
  const output = treeHash(root, ['out/web', 'out/server'])
  if (action === 'finish') {
    fs.writeFileSync(file, JSON.stringify({ inputs: current, output, builtAt: new Date().toISOString() }) + '\n')
    fs.rmSync(pending, { force: true })
  } else if (expected.output !== output) throw new Error('Web build output changed. Run npm run build:web before this check.')
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const action = process.argv[2]
    if (!['start', 'finish', 'check'].includes(action)) throw new Error('Use start, finish or check.')
    proof(root, action)
    console.log(`Web build proof: ${action} passed.`)
  } catch (error) {
    console.error(`${error.message} A missing proof requires npm run build:web.`)
    process.exitCode = 1
  }
}
