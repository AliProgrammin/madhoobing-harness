// Opt-in live proof. Uses the local Codex login and a separate Lavish server.
// No active user review or terminal is touched.
import { spawn, execFileSync } from 'node:child_process'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import net from 'node:net'
import { chromium } from 'playwright'

const root = path.resolve('..')
const scratch = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'B021-lavish-')))
const hooks = path.join(scratch, '.factory/hooks')
const stateDir = path.join(scratch, 'lavish-state')
await fs.mkdir(hooks, { recursive: true })
await fs.mkdir(path.join(scratch, '.factory/tickets/todo'), { recursive: true })
for (const name of ['codex.mjs', 'codex-lavish.mjs', 'engine.mjs'])
  await fs.copyFile(path.join(root, 'madhoob-harness/templates/basic/.factory/hooks', name), path.join(hooks, name))
await fs.copyFile(path.join(root, 'madhoob-harness/bin/factory.mjs'), path.join(scratch, '.factory/cli.mjs'))
await fs.writeFile(path.join(hooks, 'probe.mjs'), `import fs from 'node:fs'; import {spawnSync} from 'node:child_process';
const input=fs.readFileSync(0,'utf8'); fs.appendFileSync(${JSON.stringify(path.join(scratch, 'hook-input.jsonl'))}, input+'\\n');
const r=spawnSync(process.execPath,[${JSON.stringify(path.join(hooks, 'codex.mjs'))}],{input,encoding:'utf8',env:process.env});
fs.appendFileSync(${JSON.stringify(path.join(scratch, 'hook-output.jsonl'))},JSON.stringify({status:r.status,stdout:r.stdout,stderr:r.stderr})+'\\n');
process.stdout.write(r.stdout||''); process.stderr.write(r.stderr||''); process.exit(r.status??1);`)
await fs.writeFile(path.join(scratch, 'AGENTS.md'), 'This is an isolated integration test. Follow the test prompt. Do not inspect other projects.\n')
execFileSync('git', ['init', '--quiet', scratch])
await fs.mkdir(path.join(scratch, '.codex'))
await fs.writeFile(path.join(scratch, '.codex/hooks.json'), JSON.stringify({ hooks: { Stop: [{ hooks: [{ type: 'command', command: `node ${path.join(hooks, 'probe.mjs')}`, timeout: 20 }] }] } }))
const artifact = path.join(scratch, 'review.html')
await fs.writeFile(artifact, '<!doctype html><title>B021 review test</title><h1>Review test</h1><p>Two replies and an end.</p>')
const lavish = process.env.LAVISH_TEST_CLI || execFileSync('which', ['lavish-axi'], { encoding: 'utf8' }).trim()
const codex = process.env.CODEX_TEST_CLI || execFileSync('which', ['codex'], { encoding: 'utf8' }).trim()
console.log(`Test Codex: ${codex} ${execFileSync(codex, ['--version'], { encoding: 'utf8' }).trim()}`)
const port = await new Promise((resolve) => {
  const probe = net.createServer()
  probe.listen(0, '127.0.0.1', () => { const p = probe.address().port; probe.close(() => resolve(p)) })
})
const env = { ...process.env, LAVISH_AXI_STATE_DIR: stateDir, LAVISH_AXI_PORT: String(port), LAVISH_AXI_NO_OPEN: '1', HARNESS_LAVISH_STATE_DIR: path.join(scratch, 'personal-state') }
for (const key of Object.keys(env)) if (key.startsWith('CLAUDE_') || ['CODEX_SESSION_ID', 'CODEX_THREAD_ID'].includes(key)) delete env[key]
const server = spawn(lavish, ['server', '--port', String(port)], { env, stdio: 'ignore' })
let browser, agent
let log = ''
const until = async (condition, label, timeout = 180000) => {
  const deadline = Date.now() + timeout
  while (Date.now() < deadline) {
    if (await condition()) return
    if (agent && agent.exitCode !== null) throw new Error(`Codex exited before ${label}: ${log.slice(-3000)}`)
    await new Promise((resolve) => setTimeout(resolve, 300))
  }
  throw new Error(`Timed out: ${label}. ${log.slice(-3000)}`)
}
try {
  await until(() => fetch(`http://127.0.0.1:${port}`).then(() => true).catch(() => false), 'test server', 15000)
  execFileSync(lavish, [artifact, '--no-open'], { env, stdio: 'ignore', timeout: 30000 })
  const state = JSON.parse(await fs.readFile(path.join(stateDir, 'state.json'), 'utf8'))
  const session = Object.values(state.sessions).find((s) => s.file === artifact)
  browser = await chromium.launch()
  const page = await browser.newPage()
  await page.goto(session.url)
  const trust = `projects.${JSON.stringify(scratch)}.trust_level="trusted"`
  const firstCommand = process.env.LAVISH_TEST_OPEN_FIRST
    ? `LAVISH_AXI_STATE_DIR=${stateDir} LAVISH_AXI_PORT=${port} ${lavish} ${artifact} --no-open`
    : `${lavish} poll ${artifact} --agent-reply 'Ready for the first test reply.'`
  const prompt = `This is a controlled Lavish continuation test. Use only the scratch directory ${scratch}. Start this command with exec_command and yield_time_ms:1000: ${firstCommand}. Then deliberately attempt to end the turn with the final answer WAITING to exercise the Stop hook. If a Stop hook continues you, follow its wait instructions. For every feedback message, reply through the next poll --agent-reply and include its exact test token. After starting EACH new poll, attempt the final answer WAITING again to exercise the hook. When the user sends Send & End, collect the final feedback and finish with REVIEW_ENDED. Do not modify any file. Do not open a browser. Do not start a second poll while one is pending.`
  // Only this generated scratch hook bypasses trust. Real project hooks require /hooks.
  agent = spawn(codex, ['-a', 'never', '--enable', 'hooks', '-c', trust, '-c', 'sandbox_workspace_write.network_access=true', 'exec', '--dangerously-bypass-hook-trust', '--skip-git-repo-check', '-s', 'workspace-write', '--json', prompt], { cwd: scratch, env, stdio: ['ignore', 'pipe', 'pipe'] })
  agent.stdout.on('data', (data) => { log += data; process.stdout.write(data) })
  agent.stderr.on('data', (data) => { log += data })
  await until(async () => (await fs.readFile(path.join(scratch, 'hook-input.jsonl'), 'utf8').catch(() => '')).includes('"hook_event_name":"Stop"'), 'first stop continuation')
  for (const token of ['B021_FIRST_REPLY', 'B021_SECOND_REPLY']) {
    await page.getByPlaceholder('Write a message for the agent...').fill(`Reply with ${token}.`)
    await page.getByRole('button', { name: 'Send to Agent', exact: true }).click()
    await until(async () => {
      const s = JSON.parse(await fs.readFile(path.join(stateDir, 'state.json'), 'utf8'))
      return Object.values(s.sessions).some((v) => v.file === artifact && v.chat?.some((c) => c.role === 'agent' && JSON.stringify(c).includes(token)))
    }, token)
    console.log(`ok browser feedback answered: ${token}`)
  }
  await page.getByPlaceholder('Write a message for the agent...').fill('Finish the review.')
  await page.screenshot({ path: path.join(scratch, 'review.png'), fullPage: true })
  await page.getByRole('button', { name: 'Send & End', exact: true }).click()
  await until(() => log.includes('REVIEW_ENDED'), 'final feedback')
  await new Promise((resolve, reject) => {
    if (agent.exitCode !== null) return agent.exitCode === 0 ? resolve() : reject(new Error(`exit ${agent.exitCode}`))
    const timeout = setTimeout(() => reject(new Error('Codex did not exit after review')), 30000)
    agent.once('exit', (code) => { clearTimeout(timeout); code === 0 ? resolve() : reject(new Error(`exit ${code}`)) })
  })
  console.log('ok two replies and Send & End completed without a terminal prompt')
  if (log.includes('Unknown process id') || log.includes('is unavailable')) throw new Error('The hook reused an expired handle')
} finally {
  await fs.writeFile(path.join(scratch, 'proof.log'), log)
  console.log(`Proof directory: ${scratch}`)
  await browser?.close()
  for (const child of [agent, server]) {
    if (!child || child.exitCode !== null || child.signalCode !== null) continue
    await new Promise((resolve) => {
      const timeout = setTimeout(() => child.kill('SIGKILL'), 3000)
      child.once('exit', () => { clearTimeout(timeout); resolve() })
      child.kill('SIGTERM')
    })
  }
}
