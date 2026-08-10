import { contextBridge, ipcRenderer } from "electron";
const call = (ch, ...args) => ipcRenderer.invoke(ch, ...args);
const api = {
  projects: {
    list: () => call("projects:list"),
    add: () => call("projects:add"),
    scan: () => call("projects:scan"),
    remove: (id) => call("projects:remove", id),
    pickFolder: (title) => call("projects:pickFolder", title),
    init: (dir, kind) => call("projects:init", dir, kind),
    create: (parent, name, kind) => call(
      "projects:create",
      parent,
      name,
      kind
    ),
    reveal: (id) => call("project:reveal", id)
  },
  project: {
    state: (id) => call("project:state", id),
    attention: () => call("project:attention")
  },
  ticket: {
    move: (id, ticket, to) => call("ticket:move", id, ticket, to),
    create: (id, title, type) => call("ticket:new", id, title, type)
  },
  files: {
    tree: (id) => call("files:tree", id),
    read: (id, rel) => call("files:read", id, rel),
    write: (id, rel, text) => call("files:write", id, rel, text),
    artifacts: (id) => call("files:artifacts", id),
    open: (id, rel) => call("files:open", id, rel)
  },
  lavish: {
    sessions: () => call("lavish:sessions"),
    end: (file) => call("lavish:end", file)
  },
  herdr: {
    status: () => call("herdr:status"),
    pane: (paneId) => call("herdr:pane", paneId),
    panes: () => call("herdr:panes"),
    send: (paneId, text) => call("herdr:send", paneId, text),
    workspace: (id) => call("herdr:workspace", id),
    newPane: (id) => call("herdr:newPane", id),
    startAgent: (paneId, kind) => call("herdr:startAgent", paneId, kind)
  },
  preview: {
    show: (bounds, url) => call("preview:show", bounds, url),
    hide: () => call("preview:hide"),
    navigate: (url) => call("preview:navigate", url),
    reload: () => call("preview:reload"),
    back: () => call("preview:back"),
    devtools: () => call("preview:devtools"),
    console: () => call("preview:console"),
    current: () => call("preview:current"),
    clear: () => call("preview:clear")
  },
  platform: process.platform,
  terminal: {
    open: (id, cols, rows) => call("terminal:open", id, cols, rows),
    write: (id, data) => call("terminal:write", id, data),
    resize: (id, cols, rows) => call("terminal:resize", id, cols, rows)
  },
  theme: { set: (mode) => call("theme:set", mode) },
  on: (channel, fn) => {
    const listener = (_e, value) => fn(value);
    ipcRenderer.on(channel, listener);
    return () => {
      ipcRenderer.removeListener(channel, listener);
    };
  }
};
contextBridge.exposeInMainWorld("harness", api);
