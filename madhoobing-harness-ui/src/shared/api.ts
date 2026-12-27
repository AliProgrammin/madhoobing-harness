// The bridge the page calls, as one table both hosts build from. The desktop app answers
// each call over Electron IPC; the web page answers it over one WebSocket. The page never
// knows which: every call returns {ok,data} or {ok,error}, so it always has something to show.
import type { CheckRun, DeletePlan, FileNode, InstallPlan, OfficeDoc, Pane, Project, ProjectState, UninstallPlan, WaitTarget } from './types.js'
import type { EditorChanges, Hunk, LineBlame, SeenFile, Unpushed } from './git.js'
import type { ZoomMove } from './zoom.js'
import type { AgentKind, ChatView, QuestionReply } from './chat.js'
import type { Said } from './captain.js'
import type { PagePlace, T3Archived, T3Snapshot } from './t3.js'
import type { Layout } from './layout.js'
import type { OfficePage } from './office.js'

export type Res<T> = { ok: true; data: T } | { ok: false; error: string }
export type Call = <T>(channel: string, ...args: unknown[]) => Promise<Res<T>>

/** What a host pushes to the page without being asked. */
export type PushChannel =
  | 'connection:restored'
  | 'project:changed'
  | 'preview:console'
  | 'preview:url'
  | 'preview:closed'
  | 'preview:open'
  | 'preview:zoom'
  | 'artifact:zoom'
  | 'project:openUrl'
  | 'questions:sent'
  | 'office:stopped'
  | 'notify:open'
  | 'terminal:data'
  | 'chat:changed'
  | 'chatterm:data'
  | 't3:changed'
  | 'projects:changed'
export type On = (channel: PushChannel, fn: (value: any) => void) => () => void

export function makeApi(call: Call, on: On, platform: string) {
  return {
    projects: {
      list: () => call<Project[]>('projects:list'),
      add: () => call<Project | null>('projects:add'),
      scan: () => call<Project[]>('projects:scan'),
      remove: (id: string) => call<void>('projects:remove', id),
      /** The order of the list. */
      order: (ids: string[]) => call<void>('projects:order', ids),
      /** Take the last change of the captain back (`projects:changed`). */
      undo: () => call<string>('projects:undo'),
      /** Undo of a remove. */
      restore: (id: string) => call<Project>('projects:restore', id),
      deletePlan: (id: string) => call<DeletePlan>('projects:deletePlan', id),
      /** Move the folder of the project to the Trash. */
      delete: (id: string) => call<void>('projects:delete', id),
      uninstallPlan: (id: string) => call<UninstallPlan>('projects:uninstallPlan', id),
      uninstall: (id: string) => call<string[]>('projects:uninstall', id),
      /** What the installer does in a folder. It writes nothing. */
      plan: (dir: string) => call<InstallPlan>('projects:plan', dir),
      pickFolder: (title: string) => call<string | null>('projects:pickFolder', title),
      /** Put the harness in a folder, and the folder in the list. */
      init: (dir: string) => call<Project>('projects:init', dir),
      /** Move a project of the first harness to .harness. */
      move: (id: string) => call<ProjectState>('projects:move', id),
      create: (parent: string, name: string) =>
        call<{ project: Project; steps: { step: string; ok: boolean; detail: string }[] }>('projects:create', parent, name),
      /** The own logo of the project as a data URL, or null. */
      logo: (id: string) => call<string | null>('projects:logo', id),
      reveal: (id: string) => call<void>('project:reveal', id),
    },
    project: {
      state: (id: string) => call<ProjectState>('project:state', id),
    },
    git: {
      /** Commit the checked files as the page showed them. Another file never goes in. */
      commit: (id: string, message: string, files: SeenFile[]) => call<{ hash: string; files: number }>('git:commit', id, message, files),
      push: (id: string) => call<{ branch: string; remote: string }>('git:push', id),
      unpushed: (id: string) => call<Unpushed>('git:unpushed', id),
      /** A small model of the user's Claude or Codex plan reads the changes and writes one line. */
      writeLine: (id: string, paths: string[]) => call<{ line: string; by: string }>('git:writeLine', id, paths),
      /** The Files editor's view of git: changed files against HEAD and recent commits. */
      changes: (id: string, knownHead: string | null = null) => call<EditorChanges>('git:changes', id, knownHead),
      /** A file's text at HEAD, at a commit, or at a commit's parent (`<hash>^`). */
      textAt: (id: string, rel: string, rev: string) =>
        call<{ text: string | null; binary: boolean; ignored?: boolean }>('git:textAt', id, rel, rev),
      fileHistory: (id: string, rel: string) => call<LineBlame[]>('git:fileHistory', id, rel),
      blame: (id: string, rel: string, line: number) => call<LineBlame | null>('git:blame', id, rel, line),
      lineHistory: (id: string, rel: string, start: number, end: number) =>
        call<LineBlame[]>('git:lineHistory', id, rel, start, end),
      revertHunk: (id: string, rel: string, hunk: Hunk) => call<void>('git:revertHunk', id, rel, hunk),
      revertFile: (id: string, rel: string) => call<void>('git:revertFile', id, rel),
    },
    questions: {
      /** Write the answer in the slice that asks, and give its path. Null: the question waits. */
      answer: (id: string, item: string, question: string, answer: string | null) => call<string>('questions:answer', id, item, question, answer),
      /** A question that the user left for later waits for the user again. */
      again: (id: string, item: string) => call<string>('questions:again', id, item),
    },
    interrogator: {
      annotate: (id: string, rel: string) =>
        call<{ url: string; mode: 'annotate'; file?: string }>('interrogator:annotate', id, rel),
      review: (id: string) =>
        call<{ url: string; mode: 'review' }>('interrogator:review', id),
      questions: (id: string) =>
        call<{ url: string; mode: 'questions' }>('interrogator:questions', id),
    },
    files: {
      /** The tree from the project root, or below one folder. A folder with no `children`
       *  is not read yet. */
      tree: (id: string, rel = '', depth = 3) => call<FileNode[]>('files:tree', id, rel, depth),
      /** Every file of the project, for "go to file". */
      list: (id: string) => call<{ paths: string[]; capped: boolean }>('files:list', id),
      stamps: (id: string, rels: string[]) => call<Record<string, number | null>>('files:stamps', id, rels),
      search: (id: string, query: string, matchCase = false) =>
        call<{ hits: { path: string; line: number; col: number; text: string }[]; files: number; capped: boolean }>(
          'files:search', id, query, matchCase),
      /** `text` is null for a viewer file and for a binary one (`kind: 'binary'`). `asText`
       *  reads a binary file as text, for reading only (`binary: true`). */
      read: (id: string, rel: string, asText = false) =>
        call<{ text: string | null; kind: string; ext: string; url: string; size: number; binary?: boolean }>('files:read', id, rel, asText),
      write: (id: string, rel: string, text: string) => call<void>('files:write', id, rel, text),
      makeWritable: (id: string, rel: string) => call<void>('files:makeWritable', id, rel),
      /** A new empty file or folder. A name that exists is refused. */
      create: (id: string, rel: string, folder = false) => call<void>('files:create', id, rel, folder),
      rename: (id: string, rel: string, to: string) => call<void>('files:rename', id, rel, to),
      /** Desktop only: put a file or a folder in the Trash. The web page hides the action. */
      trash: (id: string, rel: string) => call<void>('files:trash', id, rel),
      /** Saves an image pasted or dropped on the terminal and returns its absolute path. */
      pasteImage: (id: string, dataUrl: string) => call<string>('files:pasteImage', id, dataUrl),
      createCredentials: (id: string) => call<void>('files:createCredentials', id),
      open: (id: string, rel: string) => call<string>('files:open', id, rel),
      /** Desktop only: show the file in Finder. The web page hides the action. */
      reveal: (id: string, rel: string) => call<boolean>('files:reveal', id, rel),
      /** A url a frame in the page may load: a pdf or an html page from the project. */
      frame: (id: string, rel: string) => call<string>('files:frame', id, rel),
      /** Electron: while on, Cmd +, Cmd - and Cmd 0 zoom the artifact (`artifact:zoom`), not the app. */
      zoomKeys: (on: boolean) => call<boolean>('files:zoomKeys', on),
      office: (id: string, rel: string) => call<OfficeDoc>('files:office', id, rel),
      /** True when this app has the Office editor. */
      canEdit: () => call<boolean>('files:canEdit'),
      /** The page that edits a deck, a sheet, a document or a video. */
      edit: (id: string, rel: string) => call<OfficePage>('files:edit', id, rel),
    },
    checks: {
      /** The commands the Run button runs: the project's light checks. */
      commands: (id: string) => call<{ label: string; command: string }[]>('checks:commands', id),
      /** Start the checks. It returns at once; `state` follows the run. */
      run: (id: string) => call<CheckRun>('checks:run', id),
      stop: () => call<boolean>('checks:stop'),
      state: (id: string) => call<CheckRun | null>('checks:state', id),
    },
    herdr: {
      status: () => call<{ running: boolean; installed: boolean; socket: string }>('herdr:status'),
      panes: () => call<Record<string, Pane[]>>('herdr:panes'),
      /** Take a choice of the question that the pane shows. */
      answer: (paneId: string, question: string, choice: string) => call<void>('herdr:answer', paneId, question, choice),
      focus: (paneId: string) => call<void>('herdr:focus', paneId),
    },
    preview: {
      show: (bounds: { x: number; y: number; width: number; height: number }, urlOrProjectId = '', projectId?: string) =>
        call<boolean>('preview:show', bounds, urlOrProjectId, projectId),
      hide: (projectId?: string) => call<boolean>('preview:hide', projectId),
      navigate: (url: string, projectId?: string) => call<boolean>('preview:navigate', url, projectId),
      reload: (projectId?: string) => call<boolean>('preview:reload', projectId),
      back: (projectId?: string) => call<boolean>('preview:back', projectId),
      devtools: (projectId?: string) => call<boolean>('preview:devtools', projectId),
      console: (projectId?: string) => call<{ level: string; text: string; source: string; line: number }[]>('preview:console', projectId),
      current: (projectId?: string) => call<string>('preview:current', projectId),
      clear: (projectId?: string) => call<boolean>('preview:clear', projectId),
      /** The page's own zoom factor after the move, or now when no move is given. */
      zoom: (move?: ZoomMove, projectId?: string) => call<number>('preview:zoom', move, projectId),
    },
    platform,
    terminal: {
      open: (id: string, cols: number, rows: number) => call<{ herdr: boolean }>('terminal:open', id, cols, rows),
      write: (id: string, data: string) => call<boolean>('terminal:write', id, data),
      resize: (id: string, cols: number, rows: number) => call<boolean>('terminal:resize', id, cols, rows),
    },
    /** Where pages open. `open` sends a url there, and answers true when the page went to
     *  the app's browser panel. The address bar of the panel uses `preview.navigate`. */
    browser: {
      outside: () => call<boolean>('browser:outside'),
      setOutside: (on: boolean) => call<boolean>('browser:setOutside', on),
      open: (url: string, projectId?: string, place?: PagePlace) => call<boolean>('browser:open', url, projectId, place),
    },
    /** Desktop only: the notifications for a new wait on the user. `viewing` reports the
     *  project on the screen, which gets none. `pending` hands over the notification that
     *  the user clicked while the app had no window. `finished` is the setting that also
     *  shows one for a finished agent. */
    notify: {
      viewing: (projectId: string | null) => call<boolean>('notify:viewing', projectId),
      pending: () => call<WaitTarget | null>('notify:pending'),
      finished: () => call<boolean>('notify:finished'),
      setFinished: (on: boolean) => call<boolean>('notify:setFinished', on),
    },
    /** Desktop only: the agent chats (Claude and Codex) of the new workspace. The main process owns each
     *  session; `chat:changed` pushes the new picture of a chat. The web page refuses. */
    chat: {
      list: () => call<ChatView[]>('chat:list'),
      /** The saved draft and panel layout of each chat, and the chat that shows in each project. */
      memory: () => call<{ drafts: Record<string, string>; current: Record<string, string>; layouts: Record<string, Layout> }>('chat:memory'),
      /** A new chat with an agent (Claude when none is given), with its start panel layout. */
      create: (projectId: string, layout?: Layout, agent?: AgentKind) => call<ChatView>('chat:create', projectId, layout, agent),
      setDraft: (key: string, text: string) => call<boolean>('chat:setDraft', key, text),
      setLayout: (key: string, layout: Layout) => call<boolean>('chat:setLayout', key, layout),
      setCurrent: (projectId: string, key: string) => call<boolean>('chat:setCurrent', projectId, key),
      /** The chat on the screen, or null. Its questions make no notification. */
      viewing: (key: string | null) => call<boolean>('chat:viewing', key),
      send: (key: string, text: string) => call<ChatView>('chat:send', key, text),
      /** A question takes a reply (null is Skip); a permission takes an option id. */
      answer: (key: string, askId: string, reply: QuestionReply | string | null) => call<boolean>('chat:answer', key, askId, reply),
      cancel: (key: string) => call<boolean>('chat:cancel', key),
    },
    /** Desktop only: the terminal of each chat, a shell in the folder of the chat. `open` starts it
     *  when it does not run and gives the output so far; `chatterm:data` pushes the rest. */
    chatTerminal: {
      open: (key: string, cols: number, rows: number) => call<{ backlog: string; cwd: string }>('chatterm:open', key, cols, rows),
      write: (key: string, data: string) => call<boolean>('chatterm:write', key, data),
      resize: (key: string, cols: number, rows: number) => call<boolean>('chatterm:resize', key, cols, rows),
    },
    /** Desktop only (F175): T3 Code, the chat of the new workspace. `start` installs it when
     *  needed and starts its server; `t3:changed` pushes each change of the threads and their
     *  waits. `page` gives the address of a thread, signed in. */
    t3: {
      start: () => call<T3Snapshot>('t3:start'),
      snapshot: () => call<T3Snapshot>('t3:snapshot'),
      create: (projectId: string, agent?: string) => call<string>('t3:create', projectId, agent),
      /** F177: the thread of a project that opens: its thread, else a new one. */
      ensure: (projectId: string) => call<string>('t3:ensure', projectId),
      setCurrent: (projectId: string, threadId: string) => call<boolean>('t3:setCurrent', projectId, threadId),
      /** The thread on the screen, or null. Its waits make no notification. */
      viewing: (threadId: string | null) => call<boolean>('t3:viewing', threadId),
      answer: (threadId: string, requestId: string, choiceId: string) => call<boolean>('t3:answer', threadId, requestId, choiceId),
      /** Send a message for the user: to the thread that is named, else to the thread that an earlier
       *  answer started, else to a new one. Gives the thread. */
      tell: (projectId: string, text: string, threadId?: string) => call<string>('t3:tell', projectId, text, threadId),
      page: (threadId: string) => call<string>('t3:page', threadId),
      /** The last things that the agent of a chat said, the newest last. */
      said: (threadId: string) => call<Said[]>('t3:said', threadId),
      /** Stop the agent of a chat. */
      stop: (threadId: string) => call<boolean>('t3:stop', threadId),
      rename: (threadId: string, title: string) => call<boolean>('t3:rename', threadId, title),
      /** Archive a chat, or put it back. A chat whose agent works is refused. */
      archive: (threadId: string, on: boolean) => call<boolean>('t3:archive', threadId, on),
      archived: (projectId: string) => call<T3Archived[]>('t3:archived', projectId),
      /** F169: add a folder to the chats of a project: another Harness project, or a folder that
       *  the user picks in the folder dialog ('pick'). */
      addFolder: (projectId: string, from: { project: string } | 'pick') => call<T3Snapshot>('t3:addFolder', projectId, from),
      removeFolder: (projectId: string, folderId: string) => call<T3Snapshot>('t3:removeFolder', projectId, folderId),
    },
    on,
  }
}

export type HarnessApi = ReturnType<typeof makeApi>
