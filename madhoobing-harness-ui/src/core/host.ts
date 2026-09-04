// What the modules in this folder need from whoever runs them. The desktop app's main process
// is one host; a web server is another. Nothing in this folder imports the host's runtime:
// the host describes itself once, here, and every module reads it from here.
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
  /** Show a url in the app's browser panel. */
  openUrl(url: string): void
}

let current: Host | null = null

export function setHost(h: Host): void {
  current = h
}

export function host(): Host {
  if (!current) throw new Error('No host set. Call setHost before using the core modules.')
  return current
}
