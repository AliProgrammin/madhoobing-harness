import { createHash } from 'node:crypto'
import { realpathSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

export function projectRoot(dir: string): string {
  try { return realpathSync(dir) } catch { return path.resolve(dir) }
}

export function legacySessionName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, '-').slice(0, 40) || 'project'
}

export function sessionName(projectPath: string): string {
  const root = projectRoot(projectPath)
  const hash = createHash('sha256').update(root).digest('hex').slice(0, 24)
  return `h-${legacySessionName(path.basename(root)).slice(0, 12)}-${hash}`
}

export function namedSocket(name: string): string {
  return path.join(os.homedir(), '.config', 'herdr', 'sessions', name, 'herdr.sock')
}

export function sessionSocket(projectPath: string): string {
  return namedSocket(sessionName(projectPath))
}

export function insideProject(cwd: unknown, projectPath: string): boolean {
  if (typeof cwd !== 'string' || !cwd || !path.isAbsolute(cwd)) return false
  const root = projectRoot(projectPath)
  const dir = projectRoot(cwd)
  return dir === root || dir.startsWith(root + path.sep)
}
