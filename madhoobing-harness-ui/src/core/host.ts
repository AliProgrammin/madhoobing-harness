// What the modules in this folder need from whoever runs them. The desktop app's main process
// is one host; a web server is another. Nothing in this folder imports the host's runtime:
// the host describes itself once, here, and every module reads it from here.
import type { Project, WaitNote } from '../shared/types.js'

export interface Host {
  /** Where this host keeps the project list and the app's preferences. */
  userData: string
  /** The folder with the copy of the harness that the app puts in a project. */
  harness: string
  /** The folder with the built copy of the Office editor. It may be missing, and a host without it shows
   *  the plain view of a deck, a sheet or a document. */
  office?: string
  /** The binary that runs the scripts of the harness, and the environment that makes it behave as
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
  /** F169: a folder that the user added to the chats of a project and that is not a project of
   *  Harness, by its id, so that the Files and Diff panels can open it. Null for an id that is
   *  not such a folder now. A host without it opens only the projects of Harness. */
  folder?(id: string): Project | null
}

let current: Host | null = null

export function setHost(h: Host): void {
  current = h
}

export function host(): Host {
  if (!current) throw new Error('No host set. Call setHost before using the core modules.')
  return current
}
