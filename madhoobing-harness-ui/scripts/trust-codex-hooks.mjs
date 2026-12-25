// Codex runs a project hook only after the user trusts it. The user runs this one time, and again after a harness
// update that changes the hooks. The trust is a decision of the user, so an agent runs this only after the user said so.
//   node scripts/trust-codex-hooks.mjs          show what Codex trusts now. Changes nothing.
//   node scripts/trust-codex-hooks.mjs --yes    trust the harness hooks of each project in the Harness app
// It trusts only the hooks that start .harness/activity.mjs, and the folders of these projects.
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const home = os.homedir(), support = path.join(home, 'Library/Application Support')
const yes = process.argv.includes('--yes')
const list = process.env.TRUST_PROJECTS ?? path.join(support, 'madhoobing-harness-ui/projects.json')
const cwds = JSON.parse(fs.readFileSync(list, 'utf8')).map((p) => p.path).filter((d) => fs.existsSync(path.join(d, '.harness/activity.mjs')) && fs.existsSync(path.join(d, '.codex/hooks.json')))
// Orca gives each Codex account its own home.
const orca = path.join(support, 'orca/codex-accounts')
const homes = process.env.CODEX_HOME ? [process.env.CODEX_HOME]
  : [path.join(home, '.codex'), ...(fs.existsSync(orca) ? fs.readdirSync(orca).map((a) => path.join(orca, a, 'home')) : [])].filter((h) => fs.existsSync(path.join(h, 'config.toml')))

async function session(codexHome, work) {
  const child = spawn('codex', ['app-server'], { stdio: ['pipe', 'pipe', 'ignore'], env: { ...process.env, CODEX_HOME: codexHome } })
  const waits = new Map()
  let text = '', id = 0
  child.stdout.on('data', (d) => {
    text += d
    for (let i; (i = text.indexOf('\n')) >= 0; text = text.slice(i + 1)) {
      const m = JSON.parse(text.slice(0, i)), w = waits.get(m.id)
      if (w && ('result' in m || 'error' in m)) m.error ? w.no(Error(m.error.message)) : w.ok(m.result)
    }
  })
  const call = (method, params) => new Promise((ok, no) => {
    waits.set(++id, { ok, no })
    child.stdin.write(JSON.stringify({ id, method, params }) + '\n')
    setTimeout(() => no(Error('Codex did not answer.')), 20000).unref()
  })
  try {
    await call('initialize', { clientInfo: { name: 'harness-trust', version: '1' } })
    child.stdin.write('{"method":"initialized"}\n')
    return await work(call)
  } finally { child.kill() }
}
const write = (call, keyPath, value) => call('config/batchWrite', { edits: [{ keyPath, value, mergeStrategy: 'upsert' }], reloadUserConfig: true })
const own = (e) => e.hooks.filter((h) => h.sourcePath === path.join(e.cwd, '.codex/hooks.json') && h.command?.includes('.harness') && h.command.includes('activity.mjs'))

for (const codexHome of homes) {
  console.log('\n' + codexHome.replace(home, '~'))
  const read = () => session(codexHome, async (call) => (await call('hooks/list', { cwds })).data)
  let data = await read()
  if (yes) {
    const closed = data.filter((e) => !own(e).length).map((e) => e.cwd)
    if (closed.length) {
      await session(codexHome, (call) => write(call, 'projects', Object.fromEntries(closed.map((d) => [d, { trust_level: 'trusted' }]))))
      data = await read()
    }
    const state = Object.fromEntries(data.flatMap(own).filter((h) => h.trustStatus !== 'trusted').map((h) => [h.key, { trusted_hash: h.currentHash }]))
    if (Object.keys(state).length) await session(codexHome, (call) => write(call, 'hooks.state', state))
    data = await read()
  }
  for (const e of data) {
    const all = own(e), good = all.filter((h) => h.trustStatus === 'trusted').length
    console.log(`  ${path.basename(e.cwd).padEnd(24)} ${!all.length ? 'the folder is not trusted, so no hook runs' : good === all.length ? `all ${good} hooks run` : `${good} of ${all.length} hooks run`}`)
  }
}
if (!yes) console.log('\nTo trust them: node scripts/trust-codex-hooks.mjs --yes')
