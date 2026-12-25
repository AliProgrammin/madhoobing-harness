// The Office view of Files: the page where the user points at a part of a deck, a sheet or a document.
// The editor is the user's own program in a private repository, so this one has no copy of it: `npm run
// office` puts a built copy in resources/office, which Git ignores. An app without the copy shows the
// plain view of these files (ArtifactViewer).
//
// The editor runs as one server on this computer, with its own data folder in the one of the app. It opens
// only files in the folders that this file names, and it stops by itself when nobody looks at a file for
// 15 minutes or when the app is gone.
import { fork, type ChildProcess } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { Project } from '../shared/types.js'
import { CUTS, OFFICE, type OfficePage } from '../shared/office.js'
import { realInside } from './files.js'
import { host } from './host.js'

interface Server {
  child: ChildProcess
  port: number
  /** The server answers only a page that has it. */
  key: string
  folders: string[]
}
let server: Promise<Server> | null = null

const data = (...rel: string[]): string => path.join(host().userData, 'office', ...rel)
const quoted = (s: string): string => `'${s.replaceAll("'", `'\\''`)}'`

/** The editor finds ffmpeg on the PATH, and an app started from the Finder has a short one. */
function env(built: string): NodeJS.ProcessEnv {
  const base = { ...process.env, ...host().nodeEnv }
  const dirs = [`${os.homedir()}/.local/bin`, '/opt/homebrew/bin', '/usr/local/bin', ...(base.PATH ?? '').split(':')]
  return {
    ...base,
    PATH: [...new Set(dirs.filter(Boolean))].join(':'),
    PORT: '0',
    AIWS_EMBED: '1',
    AIWS_SETTINGS: data('settings.json'),
    AIWS_CHANGES_DIR: data('changes'),
    AIWS_DIST: path.join(built, 'web'),
    ...shared(built),
  }
}

/** What the server and the tool of the agents both need. The two find each other through AIWS_WORK. */
const shared = (built: string): Record<string, string> => ({
  AIWS_WORK: data('work'),
  AIWS_RENDERER: 'libreoffice',
  AIWS_WORKER: path.join(built, 'worker.py'),
  AIWS_TEMPLATE: path.join(built, 'Blank.pptx'),
})

/** The command that an agent runs in a terminal. It runs with the app itself, so it needs no Node. */
function writeTool(built: string): void {
  // Only what the host adds to its own environment: the rest can hold a secret, and this is a file.
  const added = Object.entries(host().nodeEnv).filter(([k, v]) => process.env[k] !== v)
  const set = [...added, ...Object.entries(shared(built))].map(([k, v]) => `${k}=${quoted(v ?? '')}`)
  fs.mkdirSync(data(), { recursive: true })
  fs.writeFileSync(data('office'), `#!/bin/sh\n# The app writes this file.\n${set.join(' ')} exec ${quoted(host().node)} ${quoted(path.join(built, 'office.mjs'))} "$@"\n`, { mode: 0o755 })
}

/** The next message of the server that has `key`. It fails when the server stops first. */
function said<T>(child: ChildProcess, key: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const done = (): void => {
      clearTimeout(late)
      child.off('message', on)
      child.off('exit', gone)
    }
    const on = (m: unknown): void => {
      if (!m || typeof m !== 'object' || !(key in m)) return
      done()
      resolve(m as T)
    }
    const gone = (): void => {
      done()
      reject(new Error('The editor did not start. Close the file and open it again.'))
    }
    const late = setTimeout(gone, 20_000)
    child.on('message', on)
    child.once('exit', gone)
  })
}

async function start(built: string): Promise<Server> {
  writeTool(built)
  const log = fs.openSync(data('server.log'), 'w')
  const { node } = host()
  const child = fork(path.join(built, 'server.mjs'), [], { execPath: node, execArgv: [], env: env(built), stdio: ['ignore', log, log, 'ipc'] })
  fs.closeSync(log)
  child.once('error', () => child.emit('exit'))
  child.once('exit', () => {
    server = null
    host().send('office:stopped')
  })
  const { port, key } = await said<{ port: number; key: string }>(child, 'port')
  return { child, port, key, folders: [] }
}

/** The built copy, or null when this app has none. */
const copy = (): string | null => {
  const built = host().office
  return built && fs.existsSync(path.join(built, 'server.mjs')) ? built : null
}
export const available = (): boolean => copy() !== null

/** The page of a file of a project. */
export async function open(project: Project, rel: string): Promise<OfficePage> {
  const built = copy()
  if (!built) throw new Error('This app has no Office editor.')
  if (!OFFICE.test(rel) && !CUTS.test(rel)) throw new Error('The Office editor cannot open this kind of file.')
  const [root, file] = await Promise.all([fs.promises.realpath(project.path), realInside(project.path, rel)])
  const s = await (server ??= start(built).catch((e: Error) => {
    server = null
    throw e
  }))
  if (!s.folders.includes(root)) {
    s.folders.push(root)
    const heard = said(s.child, 'folders')
    s.child.send({ folders: s.folders })
    await heard
  }
  return { url: `http://127.0.0.1:${s.port}/?key=${s.key}&file=${encodeURIComponent(file)}`, tool: `"${data('office')}"` }
}
