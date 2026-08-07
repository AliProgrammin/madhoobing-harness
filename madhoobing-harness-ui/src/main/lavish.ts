// Lavish sessions.
//
// Lavish is the agent's review surface: it serves an HTML artifact and waits for the user
// to annotate it. It opens the system browser itself, which is why sessions pile up
// unnoticed - the app can neither stop that nor should try. What it can do is list what
// is open, show it in the browser panel instead, and end the ones you are done with.
//
// The state file is Lavish's own; this only reads it.
import { execFile } from 'node:child_process'
import { promises as fs } from 'node:fs'
import { existsSync } from 'node:fs'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'

const run = promisify(execFile)
const STATE = path.join(os.homedir(), '.lavish-axi', 'state.json')

import type { LavishSession as Session } from '../shared/types.js'
export type { LavishSession } from '../shared/types.js'

/** Is anything actually listening? A session marked open in the state file is stale once
 *  the server is gone, and showing a link that cannot load is worse than showing nothing. */
function listening(url: string): Promise<boolean> {
  return new Promise((resolve) => {
    let port = 0
    try {
      port = Number(new URL(url).port) || 80
    } catch {
      return resolve(false)
    }
    const sock = net.createConnection({ host: '127.0.0.1', port })
    const done = (up: boolean): void => {
      sock.destroy()
      resolve(up)
    }
    sock.setTimeout(600)
    sock.on('connect', () => done(true))
    sock.on('error', () => done(false))
    sock.on('timeout', () => done(false))
  })
}

/** The artifact's own <title>, which says far more than a hex id. */
async function titleOf(file: string): Promise<string> {
  try {
    const html = await fs.readFile(file, 'utf8')
    const match = html.match(/<title>([^<]{1,120})<\/title>/i)
    if (match) return match[1].trim()
  } catch {
    /* the file may be gone */
  }
  return path.basename(file, '.html')
}

export async function sessions(projects: { id: string; path: string }[]): Promise<Session[]> {
  if (!existsSync(STATE)) return []
  let state: any
  try {
    state = JSON.parse(await fs.readFile(STATE, 'utf8'))
  } catch {
    return []
  }

  const out: Session[] = []
  for (const [id, s] of Object.entries<any>(state?.sessions ?? {})) {
    if (String(s?.status || '') !== 'open') continue
    const url = String(s?.url || '')
    if (!url || !(await listening(url))) continue
    const file = String(s?.file || '')
    const owner = projects.find((p) => path.resolve(file).startsWith(path.resolve(p.path) + path.sep))
    out.push({
      id,
      url,
      file,
      title: await titleOf(file),
      status: String(s.status),
      pending: Number(s?.pending_prompts ?? 0),
      projectId: owner?.id ?? null,
    })
  }
  return out
}

/** End a session the way Lavish itself would, so its state stays its own. */
export async function end(file: string): Promise<void> {
  await run('npx', ['-y', 'lavish-axi', 'end', file], { timeout: 30_000 })
}
