// Loads a program that a tool of the harness needs, in a process of its own. A slow network then never holds an agent:
// after a minute the command says so and ends, the load goes on, and no second one starts beside it.
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

// `node <script> load-program` puts the program at `ready` in one step, or says on stderr why it cannot.
export async function load(ready, script, wait = 60000) {
  const note = ready + '.load', log = ready + '.log', done = () => fs.existsSync(ready)
  if (done()) return
  const works = () => { try { return process.kill(Number(fs.readFileSync(note, 'utf8')), 0) && Date.now() - fs.statSync(note).mtimeMs < 3600000 } catch { return false } }
  if (!works()) {
    fs.mkdirSync(path.dirname(ready), { recursive: true })
    const out = fs.openSync(log, 'w'), child = spawn(process.execPath, [...process.execArgv, script, 'load-program'], { detached: true, stdio: ['ignore', 'ignore', out], windowsHide: true })
    fs.closeSync(out); child.unref()
    fs.writeFileSync(note, String(child.pid))
  }
  for (const end = Date.now() + wait; Date.now() < end && works() && !done();) await new Promise(r => setTimeout(r, 100))
  if (!done() && works()) throw Error('It still loads, because the network is slow. Go on with your work and run this command again in some minutes. The load goes on by itself.')
  const said = fs.existsSync(log) ? fs.readFileSync(log, 'utf8').trim() : ''
  for (const file of [note, log]) fs.rmSync(file, { force: true })
  if (!done()) throw Error(said || 'The load stopped before its end.')
}
