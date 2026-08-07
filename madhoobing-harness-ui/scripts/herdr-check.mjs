// herdr, for real. Creates a workspace in a throwaway project, starts a shell pane,
// reads what it prints, types into it, and reads the result back. Then cleans up.
import { promises as fs } from 'node:fs'
import net from 'node:net'; import os from 'node:os'; import path from 'node:path'
import { realpathSync } from 'node:fs'
const real = (p) => { try { return realpathSync(p) } catch { return path.resolve(p) } }

const SOCK = process.env.HERDR_SOCKET_PATH || path.join(os.homedir(), '.config/herdr/herdr.sock')
let n = 0
const call = (method, params = {}) =>
  new Promise((res, rej) => {
    const s = net.createConnection(SOCK); const id = `t${++n}`; let buf = ''
    s.on('connect', () => s.write(JSON.stringify({ id, method, params }) + '\n'))
    s.on('data', (c) => { buf += c; let i
      while ((i = buf.indexOf('\n')) !== -1) { const l = buf.slice(0, i); buf = buf.slice(i + 1)
        if (!l.trim()) continue; let m; try { m = JSON.parse(l) } catch { continue }
        if (m.id !== id) continue; s.destroy(); return m.error ? rej(new Error(m.error.message)) : res(m.result) } })
    s.on('error', rej); setTimeout(() => { s.destroy(); rej(new Error('timeout ' + method)) }, 8000)
  })

const checks = []
const check = (name, pass, detail = '') => { checks.push(pass); console.log(`${pass ? 'ok  ' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`) }

const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'herdr-proj-'))
const marker = 'harness-probe-' + Math.floor(Date.now() / 1000)

const ws = await call('workspace.create', { cwd: dir, label: marker })
const wsId = String(ws?.workspace?.workspace_id ?? '')
check('a workspace is created for a project', !!wsId, wsId)

await new Promise((r) => setTimeout(r, 1200))
const list = await call('pane.list')
const mine = (list.panes || []).filter((p) => real(String(p.cwd || '')) === real(dir))
check('its pane is found by the project directory', mine.length > 0, `${mine.length} pane(s)`)

const paneId = mine[0]?.pane_id
if (paneId) {
  await call('pane.send_text', { pane_id: paneId, text: `echo ${marker}` })
  await call('pane.send_keys', { pane_id: paneId, keys: ['enter'] })
  await new Promise((r) => setTimeout(r, 3000))
  const read = await call('pane.read', { pane_id: paneId, source: 'recent', lines: 60 })
  const text = String(read?.read?.text ?? '')
  if (!text.includes(marker)) console.log('   pane showed:', JSON.stringify(text.slice(-200)))
  check('typing into a pane reaches the shell', text.includes(marker), text.trim().split('\n').pop()?.slice(0, 60))
  check('the pane reports a state', !!mine[0].agent_status, mine[0].agent_status)
} else {
  check('typing into a pane reaches the shell', false)
  check('the pane reports a state', false)
}

// leave nothing behind
await call('workspace.close', { workspace_id: wsId }).catch(() => {})
await fs.rm(dir, { recursive: true, force: true })
console.log(`\n${checks.filter(Boolean).length}/${checks.length} herdr checks passed`)
process.exit(checks.every(Boolean) ? 0 : 1)
