// The bridge the page calls, as one table both hosts build from. The desktop app answers
// each call over Electron IPC; the web page answers it over one WebSocket. The page never
// knows which: every call returns {ok,data} or {ok,error}, so it always has something to
// show, including when the CLI refuses.
import type {
  Artifact,
  Attention,
  BackupAgent,
  Behind,
  CheckRun,
  Evidence,
  FileNode,
  OfficeDoc,
  Pane,
  PlanDetail,
  PlanSubmitPayload,
  PlanSubmitResult,
  PlanSummary,
  Project,
  ProjectState,
  ShortTicket,
  Status,
  UpdateReport,
  WaitTarget,
} from './types.js'

import type { EditorChanges, GitStatus, GitDiff, Hunk, LineBlame } from './git.js'
import type { ZoomMove } from './zoom.js'

export type Res<T> = { ok: true; data: T } | { ok: false; error: string }
export type Call = <T>(channel: string, ...args: unknown[]) => Promise<Res<T>>

/** What a host pushes to the page without being asked. */
export type PushChannel =
  | 'connection:restored'
  | 'project:changed'
  | 'preview:console'
  | 'preview:url'
  | 'preview:open'
  | 'preview:zoom'
  | 'artifact:zoom'
  | 'project:openUrl'
  | 'notify:open'
  | 'terminal:data'
export type On = (channel: PushChannel, fn: (value: any) => void) => () => void

export function makeApi(call: Call, on: On, platform: string) {
  return {
    projects: {
      list: () => call<Project[]>('projects:list'),
      add: () => call<Project | null>('projects:add'),
      scan: () => call<Project[]>('projects:scan'),
      remove: (id: string) => call<void>('projects:remove', id),
      skills: (template?: string) => call<{ name: string; optional: boolean; default: boolean; summary: string }[]>('projects:skills', template),
      uninstallPlan: (id: string) => call<{ remove: string[]; keep: string[] }>('projects:uninstallPlan', id),
      uninstall: (id: string) => call<string[]>('projects:uninstall', id),
      behind: () => call<Record<string, Behind>>('projects:behind'),
      update: (id: string, dryRun = false) => call<UpdateReport>('projects:update', id, dryRun),
      dirty: (id: string) => call<string[]>('projects:dirty', id),
      notNow: (id: string, version: number) => call<void>('projects:notNow', id, version),
      pickFolder: (title: string) => call<string | null>('projects:pickFolder', title),
      init: (dir: string, kind: string, withSkills: string[] = []) =>
        call<{ project: Project; skipped: string[]; workspace: string }>('projects:init', dir, kind, withSkills),
      create: (parent: string, name: string, kind: string, withSkills: string[] = []) =>
        call<{ project: Project; steps: { step: string; ok: boolean; detail: string }[]; workspace: string }>(
          'projects:create',
          parent,
          name,
          kind,
          withSkills,
        ),
      reveal: (id: string) => call<void>('project:reveal', id),
    },
    project: {
      state: (id: string) => call<ProjectState>('project:state', id),
      attention: () => call<Attention[]>('project:attention'),
    },
    git: {
      status: (id: string) => call<GitStatus>('git:status', id),
      diff: (id: string, path: string, staged: boolean) => call<GitDiff>('git:diff', id, path, staged),
      stage: (id: string, paths: string[]) => call<void>('git:stage', id, paths),
      unstage: (id: string, paths: string[]) => call<void>('git:unstage', id, paths),
      commit: (id: string, message: string, indexToken: string) => call<{ hash: string }>('git:commit', id, message, indexToken),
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
    ticket: {
      move: (id: string, ticket: string, to: Status) => call<unknown>('ticket:move', id, ticket, to),
      create: (id: string, title: string, type: string) => call<unknown>('ticket:new', id, title, type),
      evidence: (id: string, ticket: string) => call<Evidence[]>('ticket:evidence', id, ticket),
      /** Opens a parked ticket or question (`Q3`) again: `ticket unpark` or `ask --unpark`. */
      unpark: (id: string, item: string) => call<unknown>('ticket:unpark', id, item),
      /** `show <id> --short`: null for a CLI from before the short form. */
      short: (id: string, ticket: string) => call<ShortTicket | null>('ticket:short', id, ticket),
      /** `ticket proof <id> screenshot|video|none`. */
      proof: (id: string, ticket: string, want: 'screenshot' | 'video' | 'none') => call<unknown>('ticket:proof', id, ticket, want),
      /** `ticket now <id>`: a ticket of the Later list is work for now again. */
      now: (id: string, ticket: string) => call<unknown>('ticket:now', id, ticket),
    },
    /** Type into the agent pane of a project that waits at its prompt. */
    agent: {
      /** `continue`, for a session that stopped by an error. `agent` is the host of the session. */
      continue: (id: string, agent: string) => call<void>('agent:continue', id, agent),
      /** The line that says the user sent a page. */
      tell: (id: string) => call<void>('agent:tell', id),
    },
    plans: {
      list: (id: string) => call<PlanSummary[]>('plans:list', id),
      read: (id: string, relPath: string) => call<PlanDetail>('plans:read', id, relPath),
      submit: (id: string, relPath: string, payload: PlanSubmitPayload) =>
        call<PlanSubmitResult>('plans:submit', id, relPath, payload),
    },
    questions: {
      /** Runs `factory questions` in the project and returns the path of the question page. */
      write: (id: string) => call<string>('questions:write', id),
    },
    plannotator: {
      annotate: (id: string, rel: string) =>
        call<{ url: string; mode: 'annotate'; file?: string }>('plannotator:annotate', id, rel),
      review: (id: string) =>
        call<{ url: string; mode: 'review' }>('plannotator:review', id),
      questions: (id: string) =>
        call<{ url: string; mode: 'questions' }>('plannotator:questions', id),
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
      /** Saves an image pasted or dropped on the terminal and returns its absolute path. */
      pasteImage: (id: string, dataUrl: string) => call<string>('files:pasteImage', id, dataUrl),
      artifacts: (id: string) => call<Artifact[]>('files:artifacts', id),
      createCredentials: (id: string) => call<void>('files:createCredentials', id),
      open: (id: string, rel: string) => call<string>('files:open', id, rel),
      /** Desktop only: show the file in Finder. The web page hides the action. */
      reveal: (id: string, rel: string) => call<boolean>('files:reveal', id, rel),
      /** A url a frame in the page may load: a pdf or an html page from the project. */
      frame: (id: string, rel: string) => call<string>('files:frame', id, rel),
      /** Electron: while on, Cmd +, Cmd - and Cmd 0 zoom the artifact (`artifact:zoom`), not the app. */
      zoomKeys: (on: boolean) => call<boolean>('files:zoomKeys', on),
      office: (id: string, rel: string) => call<OfficeDoc>('files:office', id, rel),
      /** A small picture of an image or a video for a tile, never the file itself. */
      thumb: (id: string, rel: string) => call<string>('files:thumb', id, rel),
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
      pane: (paneId: string) => call<string>('herdr:pane', paneId),
      panes: () => call<Record<string, Pane[]>>('herdr:panes'),
      send: (paneId: string, text: string) => call<void>('herdr:send', paneId, text),
      workspace: (id: string) => call<string>('herdr:workspace', id),
      newPane: (id: string) => call<string>('herdr:newPane', id),
      startAgent: (paneId: string, kind: string) => call<void>('herdr:startAgent', paneId, kind),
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
      scrollSettings: () => call<{ path: string; configured: boolean }>('terminal:scrollSettings'),
      configureScrolling: () => call<{ path: string; configured: boolean }>('terminal:configureScrolling'),
    },
    skills: {
      defaults: () => call<string[]>('skills:defaults'),
      setDefaults: (names: string[]) => call<string[]>('skills:setDefaults', names),
      of: (id: string) =>
        call<{ name: string; optional: boolean; default: boolean; installed: boolean; summary: string }[]>('skills:of', id),
      drift: (id: string) => call<{ skill: string; lingering: string[]; reconcile: string }[]>('skills:drift', id),
      set: (id: string, name: string, on: boolean) =>
        call<{ agreement: string; lingering?: string[]; reconcile?: string }>('skills:set', id, name, on),
    },
    backups: {
      get: (id: string) => call<BackupAgent[]>('backups:get', id),
      set: (id: string, list: BackupAgent[]) => call<BackupAgent[]>('backups:set', id, list),
    },
    /** Where pages open. `open` sends a url there, and answers true when the page went to
     *  the app's browser panel. The address bar of the panel uses `preview.navigate`. */
    browser: {
      outside: () => call<boolean>('browser:outside'),
      setOutside: (on: boolean) => call<boolean>('browser:setOutside', on),
      open: (url: string, projectId?: string) => call<boolean>('browser:open', url, projectId),
    },
    /** Desktop only: the notifications for a new wait on the user. `viewing` reports the
     *  project on the screen, which gets none. `pending` hands over the notification that
     *  the user clicked while the app had no window. `finished` is the setting that also
     *  shows one for a finished agent and for a feature that is ready. */
    notify: {
      viewing: (projectId: string | null) => call<boolean>('notify:viewing', projectId),
      pending: () => call<WaitTarget | null>('notify:pending'),
      finished: () => call<boolean>('notify:finished'),
      setFinished: (on: boolean) => call<boolean>('notify:setFinished', on),
    },
    theme: { set: (mode: 'light' | 'dark' | 'system') => call<boolean>('theme:set', mode) },
    on,
  }
}

export type HarnessApi = ReturnType<typeof makeApi>
