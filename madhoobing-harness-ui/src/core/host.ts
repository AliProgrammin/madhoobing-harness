// What the modules in this folder need from whoever runs them. The desktop app's main process
// is one host; a web server is another. Nothing in this folder imports the host's runtime:
// the host describes itself once, here, and every module reads it from here.
import type { WaitNote } from '../shared/types.js'

export interface Host {
  /** Where this host keeps the project list and the app's preferences. */
  userData: string
  /** The vendored harness's `bin/factory.mjs`, for the commands a project's own copy of
   *  the CLI cannot run: create, init, update, uninstall. */
  harnessCli: string
  /** The binary that runs the vendored CLI, and the environment that makes it behave as
   *  plain node. */
  node: string
  nodeEnv: NodeJS.ProcessEnv
  /** Push an event to the page. */
  send(channel: string, payload?: unknown): void
  /** Open a url where the user chose: the app's browser panel, or the default browser of
   *  the machine. The answer is true when the page went to the panel. */
  openUrl(url: string, projectId?: string): boolean | Promise<boolean>
  /** Show one notification of the operating system. A host without it shows none. */
  notify?(note: WaitNote): void
  /** The project that the user looks at now, with the window in front. Null for none. */
  viewing?(): string | null
}

let current: Host | null = null

export function setHost(h: Host): void {
  current = h
}

export function host(): Host {
  if (!current) throw new Error('No host set. Call setHost before using the core modules.')
  return current
}
