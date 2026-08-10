import { app, BrowserWindow, nativeTheme, ipcMain, WebContentsView, dialog, shell } from "electron";
import path from "node:path";
import { existsSync, promises, realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
import chokidar from "chokidar";
import crypto from "node:crypto";
import { execFile, execFileSync } from "node:child_process";
import { promisify } from "node:util";
import matter from "gray-matter";
import net from "node:net";
import os from "node:os";
import { spawn } from "node-pty";
const STATUSES = ["todo", "in-progress", "in-review", "done"];
const KIND_COLORS = {
  develop: "#6B5CFF",
  market: "#FFB020",
  finance: "#17C4A0",
  people: "#FF5C5C",
  default: "#8A93A3"
};
const run$1 = promisify(execFile);
const AS_NODE = { ...process.env, ELECTRON_RUN_AS_NODE: "1" };
const FACTORY_DIR = ".factory";
function isProject(dir2) {
  return existsSync(path.join(dir2, FACTORY_DIR, "tickets", "todo"));
}
function cliPath(dir2) {
  return path.join(dir2, FACTORY_DIR, "cli.mjs");
}
async function factory(dir2, args) {
  const cli = cliPath(dir2);
  if (!existsSync(cli)) throw new Error(`No factory CLI in ${dir2}. Run factory init there first.`);
  try {
    const { stdout } = await run$1(process.execPath, [cli, ...args, "--json"], {
      cwd: dir2,
      env: AS_NODE,
      timeout: 15e3,
      maxBuffer: 4 * 1024 * 1024
    });
    return JSON.parse(stdout);
  } catch (err) {
    if (err?.stdout) {
      try {
        const parsed = JSON.parse(err.stdout);
        throw new Error(parsed?.error?.message || parsed?.error?.code || "The factory CLI refused.");
      } catch (inner) {
        if (inner?.message) throw inner;
      }
    }
    throw new Error(err?.stderr?.trim() || err?.message || "The factory CLI failed.");
  }
}
async function readDirSafe(dir2) {
  try {
    return (await promises.readdir(dir2)).filter((f) => f.endsWith(".md"));
  } catch {
    return [];
  }
}
function firstHeadingOrName(raw, file2) {
  const line = raw.split("\n").find((l) => l.startsWith("# "));
  if (line) return line.slice(2).trim();
  return file2.replace(/^[A-Z]\d+-/, "").replace(/\.md$/, "").replace(/-/g, " ");
}
async function readTickets(dir2) {
  const out = [];
  for (const status of STATUSES) {
    const folder = path.join(dir2, FACTORY_DIR, "tickets", status);
    for (const file2 of await readDirSafe(folder)) {
      const full = path.join(folder, file2);
      try {
        const raw = await promises.readFile(full, "utf8");
        const { data, content } = matter(raw);
        const blocked = data["blocked-by"];
        out.push({
          id: String(data.id ?? file2.split("-")[0]),
          title: String(data.title ?? firstHeadingOrName(content, file2)),
          status,
          milestone: data.milestone ? String(data.milestone) : null,
          blockedBy: Array.isArray(blocked) ? blocked.map(String) : blocked ? [String(blocked)] : [],
          path: full,
          body: content.trim()
        });
      } catch {
        out.push({
          id: file2.split("-")[0],
          title: file2.replace(/\.md$/, ""),
          status,
          milestone: null,
          blockedBy: [],
          path: full,
          body: ""
        });
      }
    }
  }
  return out.sort((a, b) => a.id.localeCompare(b.id));
}
async function readMilestones(dir2) {
  const folder = path.join(dir2, FACTORY_DIR, "milestones");
  const out = [];
  for (const file2 of await readDirSafe(folder)) {
    const full = path.join(folder, file2);
    try {
      const { data, content } = matter(await promises.readFile(full, "utf8"));
      out.push({
        id: String(data.id ?? file2.replace(/\.md$/, "")),
        title: String(data.title ?? firstHeadingOrName(content, file2)),
        path: full
      });
    } catch {
    }
  }
  return out.sort((a, b) => a.id.localeCompare(b.id));
}
function boardOf(tickets) {
  return {
    todo: tickets.filter((t) => t.status === "todo").length,
    prog: tickets.filter((t) => t.status === "in-progress").length,
    review: tickets.filter((t) => t.status === "in-review").length,
    done: tickets.filter((t) => t.status === "done").length
  };
}
async function readProject(id, dir2) {
  const base = {
    id,
    board: { todo: 0, prog: 0, review: 0, done: 0 },
    tickets: [],
    milestones: [],
    next: null,
    panes: [],
    agent: "unknown",
    error: null
  };
  if (!isProject(dir2)) return { ...base, error: "This folder has no .factory/tickets tree." };
  const [tickets, milestones] = await Promise.all([readTickets(dir2), readMilestones(dir2)]);
  let next = null;
  try {
    next = await factory(dir2, ["next"]);
  } catch (err) {
    return { ...base, tickets, milestones, board: boardOf(tickets), error: err.message };
  }
  return { ...base, tickets, milestones, board: boardOf(tickets), next };
}
async function readKind(dir2) {
  try {
    const { data } = matter(await promises.readFile(path.join(dir2, FACTORY_DIR, "memory.md"), "utf8"));
    return typeof data.kind === "string" ? data.kind : "develop";
  } catch {
    return "develop";
  }
}
async function createProject(cli, parent, name, kind) {
  const dir2 = path.join(parent, name);
  if (existsSync(dir2)) throw new Error(`${name} already exists in that folder.`);
  const { stdout } = await run$1(process.execPath, [cli, "create", dir2, "--json"], {
    cwd: parent,
    env: AS_NODE,
    timeout: 3e4
  }).catch((err) => {
    try {
      const parsed = JSON.parse(err?.stdout || "{}");
      throw new Error(parsed?.error?.message || err?.stderr || "The harness refused to create that project.");
    } catch (inner) {
      throw inner instanceof Error ? inner : new Error(String(err));
    }
  });
  if (kind && kind !== "develop") {
    const memory = path.join(dir2, FACTORY_DIR, "memory.md");
    const body = await promises.readFile(memory, "utf8").catch(() => "");
    await promises.writeFile(memory, `---
kind: ${kind}
---

${body}`);
  }
  return dir2;
}
async function prepareProject(dir2) {
  const steps = [];
  const attempt = async (step, cmd, args) => {
    try {
      await run$1(cmd, args, { cwd: dir2, env: AS_NODE, timeout: 18e4 });
      steps.push({ step, ok: true, detail: "" });
    } catch (err) {
      steps.push({ step, ok: false, detail: String(err?.stderr || err?.message || err).split("\n")[0] });
    }
  };
  if (!existsSync(path.join(dir2, ".git"))) {
    await attempt("git", "git", ["init", "-q"]);
    await attempt("first commit", "git", ["add", "-A"]);
    await attempt("first commit", "git", ["commit", "-qm", "Scaffold from the harness"]);
  }
  if (existsSync(path.join(dir2, "package.json"))) {
    await attempt("dependencies", "npm", ["install", "--no-audit", "--no-fund"]);
  }
  return steps;
}
async function initProject(cli, dir2, kind) {
  if (!existsSync(dir2)) throw new Error("That folder does not exist.");
  if (isProject(dir2)) throw new Error("That project already has a harness.");
  let skipped = [];
  try {
    const { stdout } = await run$1(process.execPath, [cli, "init", dir2, "--json"], {
      cwd: dir2,
      env: AS_NODE,
      timeout: 3e4
    });
    skipped = JSON.parse(stdout)?.skipped ?? [];
  } catch (err) {
    try {
      const parsed = JSON.parse(err?.stdout || "{}");
      throw new Error(parsed?.error?.message || err?.stderr || "The harness refused to init that folder.");
    } catch (inner) {
      throw inner instanceof Error ? inner : new Error(String(err));
    }
  }
  if (kind && kind !== "develop") {
    const memory = path.join(dir2, FACTORY_DIR, "memory.md");
    const body = await promises.readFile(memory, "utf8").catch(() => "");
    await promises.writeFile(memory, `---
kind: ${kind}
---

${body}`);
  }
  return skipped;
}
async function moveTicket(dir2, id, to) {
  return factory(dir2, ["ticket", "move", id, to]);
}
async function newTicket(dir2, title, type = "feature") {
  return factory(dir2, ["ticket", "new", title, "--type", type]);
}
function file() {
  return path.join(app.getPath("userData"), "projects.json");
}
function idFor(dir2) {
  return crypto.createHash("sha1").update(path.resolve(dir2)).digest("hex").slice(0, 10);
}
async function list() {
  try {
    const raw = JSON.parse(await promises.readFile(file(), "utf8"));
    return (Array.isArray(raw) ? raw : []).filter((p) => existsSync(p.path));
  } catch {
    return [];
  }
}
async function save(projects) {
  await promises.mkdir(path.dirname(file()), { recursive: true });
  await promises.writeFile(file(), JSON.stringify(projects, null, 2));
}
async function add(dir2) {
  const resolved = path.resolve(dir2);
  if (!isProject(resolved)) throw new Error("That folder has no .factory/tickets tree.");
  const projects = await list();
  const existing = projects.find((p) => p.path === resolved);
  if (existing) return existing;
  const kind = await readKind(resolved);
  const project = {
    id: idFor(resolved),
    name: path.basename(resolved),
    path: resolved,
    kind,
    color: KIND_COLORS[kind] || KIND_COLORS.default,
    addedAt: Date.now()
  };
  await save([...projects, project]);
  return project;
}
async function remove(id) {
  await save((await list()).filter((p) => p.id !== id));
}
async function scan(root) {
  const found = [];
  let entries = [];
  try {
    entries = await promises.readdir(root);
  } catch {
    return found;
  }
  for (const name of entries) {
    if (name.startsWith(".")) continue;
    const dir2 = path.join(root, name);
    try {
      if (!(await promises.stat(dir2)).isDirectory()) continue;
    } catch {
      continue;
    }
    if (isProject(dir2)) found.push(await add(dir2));
  }
  return found;
}
async function get(id) {
  return (await list()).find((p) => p.id === id);
}
const SOCKET = process.env.HERDR_SOCKET_PATH || path.join(os.homedir(), ".config", "herdr", "herdr.sock");
function socketFor(projectName) {
  if (!projectName) return SOCKET;
  const slug = projectName.replace(/[^a-zA-Z0-9._-]/g, "-").slice(0, 40) || "project";
  const own = path.join(os.homedir(), ".config", "herdr", "sessions", slug, "herdr.sock");
  return existsSync(own) ? own : SOCKET;
}
function socketPath() {
  return SOCKET;
}
const AGENT_ENV$1 = { LAVISH_AXI_NO_OPEN: "1", HARNESS_UI: "1" };
let seq = 0;
function call(method, params = {}, socket = SOCKET, timeout = 5e3) {
  return new Promise((resolve, reject) => {
    if (!existsSync(socket)) return reject(new Error("herdr is not running"));
    const id = `ui_${++seq}`;
    const sock = net.createConnection(socket);
    let buf = "";
    const done = (err, value) => {
      sock.destroy();
      clearTimeout(timer);
      if (err) reject(err);
      else resolve(value);
    };
    const timer = setTimeout(() => done(new Error(`herdr timed out on ${method}`)), timeout);
    sock.on("error", (e) => done(e));
    sock.on("connect", () => sock.write(JSON.stringify({ id, method, params }) + "\n"));
    sock.on("data", (chunk) => {
      buf += chunk.toString();
      let nl;
      while ((nl = buf.indexOf("\n")) !== -1) {
        const line = buf.slice(0, nl).trim();
        buf = buf.slice(nl + 1);
        if (!line) continue;
        let msg;
        try {
          msg = JSON.parse(line);
        } catch {
          continue;
        }
        if (msg.id !== id) continue;
        if (msg.error) return done(new Error(msg.error.message || msg.error.code));
        return done(null, msg.result);
      }
    });
  });
}
function toState(raw) {
  const s = String(raw || "").toLowerCase();
  return s === "working" || s === "blocked" || s === "idle" || s === "done" ? s : "unknown";
}
function real(p) {
  try {
    return realpathSync(p);
  } catch {
    return path.resolve(p);
  }
}
async function panesFor(projectPath, projectName) {
  const res = await call("pane.list", {}, socketFor(projectName));
  const panes = res?.panes || [];
  const root = real(projectPath);
  return panes.filter((p) => {
    const cwd = real(String(p.foreground_cwd || p.cwd || ""));
    return cwd === root || cwd.startsWith(root + path.sep);
  }).map((p) => ({
    id: String(p.pane_id),
    title: String(p.agent || p.terminal_title_stripped || "shell").slice(0, 18),
    state: toState(p.agent_status),
    agent: p.agent ? String(p.agent) : null,
    message: p.terminal_title_stripped ? String(p.terminal_title_stripped) : null
  }));
}
async function panesByProject(roots) {
  const out = {};
  for (const r of roots) {
    const res = await call("pane.list", {}, socketFor(r.name)).catch(() => null);
    const panes = res?.panes || [];
    const root = real(r.path);
    out[r.id] = panes.filter((p) => {
      const cwd = real(String(p.foreground_cwd || p.cwd || ""));
      return cwd === root || cwd.startsWith(root + path.sep);
    }).map((p) => ({
      id: String(p.pane_id),
      title: String(p.agent || p.terminal_title_stripped || "shell").slice(0, 18),
      state: toState(p.agent_status),
      agent: p.agent ? String(p.agent) : null,
      message: p.terminal_title_stripped ? String(p.terminal_title_stripped) : null
    }));
  }
  return out;
}
async function readPane(paneId, lines = 160) {
  const scrollback = await call("pane.read", { pane_id: paneId, source: "recent", lines });
  const text = String(scrollback?.read?.text ?? "");
  if (text.trim()) return text;
  const visible = await call("pane.read", { pane_id: paneId, source: "visible", lines });
  return String(visible?.read?.text ?? "");
}
async function sendKeys(paneId, text) {
  await call("pane.send_text", { pane_id: paneId, text });
  await call("pane.send_keys", { pane_id: paneId, keys: ["enter"] });
}
async function workspaceOf(projectPath) {
  const root = real(projectPath);
  const res = await call("pane.list");
  const hit = (res?.panes || []).find((p) => {
    const cwd = real(String(p.cwd || p.foreground_cwd || ""));
    return cwd === root || cwd.startsWith(root + path.sep);
  });
  return hit ? String(hit.workspace_id) : "";
}
async function ensureWorkspace(projectPath, label) {
  const found = await workspaceOf(projectPath);
  if (found) return found;
  const made = await call("workspace.create", { cwd: projectPath, label, env: AGENT_ENV$1 });
  return String(made?.workspace?.workspace_id ?? "");
}
async function startAgent(paneId, kind = "claude") {
  await call("agent.start", { pane_id: paneId, name: kind, kind });
}
async function newPane(projectPath, label) {
  const found = await workspaceOf(projectPath);
  if (!found) {
    const made = await call("workspace.create", { cwd: projectPath, label, env: AGENT_ENV$1 });
    return String(made?.root_pane?.pane_id ?? "");
  }
  const res = await call("tab.create", { workspace_id: found, cwd: projectPath, env: AGENT_ENV$1 });
  return String(res?.root_pane?.pane_id ?? "");
}
function rollup(panes) {
  if (panes.some((p) => p.state === "blocked")) return "blocked";
  if (panes.some((p) => p.state === "working")) return "working";
  if (panes.length) return "idle";
  return "unknown";
}
const SKIP = /* @__PURE__ */ new Set(["node_modules", ".git", "dist", "out", ".next", "build", ".DS_Store"]);
const DESIGN = /* @__PURE__ */ new Set([".html", ".htm"]);
const IMAGE = /* @__PURE__ */ new Set([".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg", ".avif"]);
const VIDEO = /* @__PURE__ */ new Set([".mp4", ".webm", ".mov", ".m4v"]);
const TEXT = /* @__PURE__ */ new Set([
  ".md",
  ".txt",
  ".json",
  ".ts",
  ".tsx",
  ".js",
  ".jsx",
  ".mjs",
  ".css",
  ".html",
  ".yml",
  ".yaml",
  ".toml",
  ".sh",
  ".py",
  ".rs",
  ".go",
  ".sql",
  ".env",
  ".gitignore"
]);
function inside(root, target) {
  const resolved = path.resolve(root, target);
  const rel = path.relative(path.resolve(root), resolved);
  if (rel.startsWith("..") || path.isAbsolute(rel)) throw new Error("That path is outside the project.");
  return resolved;
}
async function tree(root, rel = "", depth = 3) {
  const dir2 = inside(root, rel);
  let entries;
  try {
    entries = await promises.readdir(dir2, { withFileTypes: true });
  } catch {
    return [];
  }
  const nodes = [];
  for (const e of entries.sort((a, b) => Number(b.isDirectory()) - Number(a.isDirectory()) || a.name.localeCompare(b.name))) {
    if (SKIP.has(e.name)) continue;
    const childRel = path.join(rel, e.name);
    if (e.isDirectory()) {
      nodes.push({
        name: e.name,
        path: childRel,
        dir: true,
        children: depth > 0 ? await tree(root, childRel, depth - 1) : []
      });
    } else {
      nodes.push({ name: e.name, path: childRel, dir: false });
    }
  }
  return nodes;
}
function kindOf(file2) {
  const ext = path.extname(file2).toLowerCase();
  if (DESIGN.has(ext)) return "design";
  if (IMAGE.has(ext)) return "image";
  if (VIDEO.has(ext)) return "video";
  return "other";
}
function editable(file2) {
  return TEXT.has(path.extname(file2).toLowerCase());
}
async function read(root, rel) {
  const full = inside(root, rel);
  const ext = path.extname(full).toLowerCase();
  const kind = kindOf(full);
  const url = "file://" + full;
  if (TEXT.has(ext)) return { text: await promises.readFile(full, "utf8"), kind, ext, url };
  return { text: null, kind, ext, url };
}
async function write$1(root, rel, text) {
  const full = inside(root, rel);
  if (!editable(full)) throw new Error("That file is read only here.");
  await promises.writeFile(full, text, "utf8");
}
async function artifacts(root) {
  const base = path.join(".factory", "artifacts");
  const out = [];
  async function walk(rel, depth) {
    let entries;
    try {
      entries = await promises.readdir(inside(root, rel), { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      if (e.name.startsWith(".")) continue;
      const childRel = path.join(rel, e.name);
      if (e.isDirectory()) {
        if (depth > 0) await walk(childRel, depth - 1);
        continue;
      }
      const full = inside(root, childRel);
      const st = await promises.stat(full);
      out.push({
        name: e.name,
        path: childRel,
        ext: path.extname(e.name).toLowerCase(),
        size: st.size,
        mtime: st.mtimeMs,
        kind: kindOf(e.name)
      });
    }
  }
  await walk(base, 3);
  const rank = { design: 0, image: 1, video: 2, other: 3 };
  return out.sort((a, b) => rank[a.kind] - rank[b.kind] || b.mtime - a.mtime);
}
const terminals = /* @__PURE__ */ new Map();
const AGENT_ENV = {
  LAVISH_AXI_NO_OPEN: "1",
  HARNESS_UI: "1"
};
function herdrPath() {
  for (const p of ["/opt/homebrew/bin/herdr", "/usr/local/bin/herdr", `${os.homedir()}/.local/bin/herdr`])
    if (existsSync(p)) return p;
  try {
    const found = execFileSync("which", ["herdr"], { encoding: "utf8" }).trim();
    return found || null;
  } catch {
    return null;
  }
}
function installed() {
  return herdrPath() !== null;
}
function sessionName(project) {
  return project.replace(/[^a-zA-Z0-9._-]/g, "-").slice(0, 40) || "project";
}
function send(win2, projectId, data) {
  if (!win2 || win2.isDestroyed() || win2.webContents.isDestroyed()) return;
  win2.webContents.send("terminal:data", { projectId, data });
}
function open(win2, projectId, projectPath, projectName, cols = 100, rows = 30) {
  const existing = terminals.get(projectId);
  if (existing) {
    existing.pty.resize(cols, rows);
    return { buffer: existing.buffer, herdr: true };
  }
  const herdr = herdrPath();
  if (!herdr) return { buffer: "", herdr: false };
  const pty = spawn(herdr, ["--session", sessionName(projectName)], {
    name: "xterm-256color",
    cwd: projectPath,
    cols,
    rows,
    env: { ...process.env, TERM: "xterm-256color", ...AGENT_ENV }
  });
  const terminal = { projectId, pty, buffer: "" };
  terminals.set(projectId, terminal);
  pty.onData((data) => {
    terminal.buffer = (terminal.buffer + data).slice(-2e5);
    send(win2, projectId, data);
  });
  pty.onExit(({ exitCode }) => {
    terminals.delete(projectId);
    if (!win2 || win2.isDestroyed()) return;
    send(win2, projectId, `\r
\x1B[38;5;244m[herdr detached, exit ${exitCode}]\x1B[0m\r
`);
  });
  return { buffer: "", herdr: true };
}
function write(projectId, data) {
  terminals.get(projectId)?.pty.write(data);
}
function resize(projectId, cols, rows) {
  try {
    terminals.get(projectId)?.pty.resize(cols, rows);
  } catch {
  }
}
function detach(projectId) {
  const t = terminals.get(projectId);
  if (!t) return;
  terminals.delete(projectId);
  t.pty.kill();
}
function detachAll() {
  for (const id of [...terminals.keys()]) detach(id);
}
const run = promisify(execFile);
const STATE = path.join(os.homedir(), ".lavish-axi", "state.json");
function listening(url) {
  return new Promise((resolve) => {
    let port = 0;
    try {
      port = Number(new URL(url).port) || 80;
    } catch {
      return resolve(false);
    }
    const sock = net.createConnection({ host: "127.0.0.1", port });
    const done = (up) => {
      sock.destroy();
      resolve(up);
    };
    sock.setTimeout(600);
    sock.on("connect", () => done(true));
    sock.on("error", () => done(false));
    sock.on("timeout", () => done(false));
  });
}
async function titleOf(file2) {
  try {
    const html = await promises.readFile(file2, "utf8");
    const match = html.match(/<title>([^<]{1,120})<\/title>/i);
    if (match) return match[1].trim();
  } catch {
  }
  return path.basename(file2, ".html");
}
async function sessions(projects) {
  if (!existsSync(STATE)) return [];
  let state;
  try {
    state = JSON.parse(await promises.readFile(STATE, "utf8"));
  } catch {
    return [];
  }
  const out = [];
  for (const [id, s] of Object.entries(state?.sessions ?? {})) {
    if (String(s?.status || "") !== "open") continue;
    const url = String(s?.url || "");
    if (!url || !await listening(url)) continue;
    const file2 = String(s?.file || "");
    const owner = projects.find((p) => path.resolve(file2).startsWith(path.resolve(p.path) + path.sep));
    out.push({
      id,
      url,
      file: file2,
      title: await titleOf(file2),
      status: String(s.status),
      pending: Number(s?.pending_prompts ?? 0),
      projectId: owner?.id ?? null
    });
  }
  return out;
}
async function end(file2) {
  await run("npx", ["-y", "lavish-axi", "end", file2], { timeout: 3e4 });
}
const dir = path.dirname(fileURLToPath(import.meta.url));
const DEV = !!process.env.ELECTRON_RENDERER_URL;
const E2E = !!process.env.HARNESS_E2E;
if (process.env.HARNESS_USER_DATA) app.setPath("userData", process.env.HARNESS_USER_DATA);
function hideFromDock() {
  if (E2E && process.platform === "darwin") app.dock?.hide();
}
hideFromDock();
if (E2E) {
  const bail = () => app.quit();
  process.on("SIGTERM", bail);
  process.on("SIGINT", bail);
  process.on("disconnect", bail);
}
function harnessCli() {
  return app.isPackaged ? path.join(process.resourcesPath, "harness", "bin", "factory.mjs") : path.join(dir, "../../resources/harness/bin/factory.mjs");
}
let win = null;
function toRenderer(channel, payload) {
  if (!win || win.isDestroyed() || win.webContents.isDestroyed()) return;
  win.webContents.send(channel, payload);
}
let preview = null;
const watchers = /* @__PURE__ */ new Map();
function createWindow() {
  win = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1080,
    minHeight: 680,
    show: false,
    paintWhenInitiallyHidden: true,
    title: "Harness",
    titleBarStyle: process.platform === "darwin" ? "hiddenInset" : "default",
    backgroundColor: nativeTheme.shouldUseDarkColors ? "#0E1013" : "#F6F7F9",
    icon: path.join(dir, "../../resources/icon.png"),
    webPreferences: { preload: path.join(dir, "../preload/index.mjs"), sandbox: false }
  });
  win.on("ready-to-show", () => {
    if (!E2E) win?.show();
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    openInPreview(url);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (event, url) => {
    if (url.startsWith("file://") && url.includes("/renderer/")) return;
    event.preventDefault();
    openInPreview(url);
  });
  if (DEV) void win.loadURL(process.env.ELECTRON_RENDERER_URL);
  else void win.loadFile(path.join(dir, "../renderer/index.html"));
}
const consoleLog = [];
let previewUrl = "";
function ensurePreview() {
  if (preview) return preview;
  preview = new WebContentsView({
    webPreferences: { partition: "persist:harness-preview", sandbox: true, devTools: true }
  });
  preview.webContents.on("console-message", (_e, level, message, line, sourceId) => {
    const LEVELS = ["log", "info", "warn", "error"];
    if (message.startsWith("%cElectron Security Warning")) return;
    consoleLog.push({
      level: LEVELS[level] ?? "log",
      text: message,
      source: sourceId?.split("/").pop() || "",
      line
    });
    if (consoleLog.length > 400) consoleLog.shift();
    toRenderer("preview:console", consoleLog.length);
  });
  preview.webContents.on("did-navigate", (_e, url) => {
    if (!url || url === "about:blank") return;
    previewUrl = url;
    toRenderer("preview:url", url);
  });
  preview.setBackgroundColor("#ffffff");
  win?.contentView.addChildView(preview);
  return preview;
}
function openInPreview(url) {
  consoleLog.length = 0;
  previewUrl = url;
  void ensurePreview().webContents.loadURL(url);
  toRenderer("preview:open", url);
  toRenderer("preview:url", url);
}
function hidePreview() {
  if (preview) preview.setBounds({ x: 0, y: 0, width: 0, height: 0 });
}
function watch(id, root) {
  if (watchers.has(id)) return;
  const handoff = path.join(root, ".factory", "state", "browser.url");
  const w = chokidar.watch(path.join(root, ".factory"), {
    ignoreInitial: true,
    depth: 4,
    ignored: (p) => p.includes("/state/") && p !== handoff
  });
  w.on("add", (p) => void takeHandoff(p, handoff, id));
  w.on("change", (p) => void takeHandoff(p, handoff, id));
  let timer = null;
  const ping = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => toRenderer("project:changed", id), 120);
  };
  w.on("all", ping);
  watchers.set(id, w);
}
async function takeHandoff(changed, handoff, projectId) {
  if (path.resolve(changed) !== path.resolve(handoff)) return;
  let url = "";
  try {
    url = (await promises.readFile(handoff, "utf8")).trim();
    await promises.rm(handoff, { force: true });
  } catch {
    return;
  }
  if (!/^https?:\/\/|^file:\/\//.test(url)) return;
  toRenderer("project:openUrl", { projectId, url });
  openInPreview(url);
}
async function attention() {
  const out = [];
  for (const p of await list()) {
    const state = await projectState(p.id).catch(() => null);
    if (!state) continue;
    if (state.agent === "blocked") {
      const pane = state.panes.find((x) => x.state === "blocked");
      out.push({
        id: `${p.id}:blocked`,
        projectId: p.id,
        kind: "blocked",
        title: pane?.message || "An agent is waiting on an answer",
        meta: `${p.name} · ${pane?.title ?? "pane"} blocked`,
        ticket: state.next?.item ?? null
      });
    }
    for (const t of state.tickets.filter((t2) => t2.status === "in-review")) {
      out.push({
        id: `${p.id}:${t.id}`,
        projectId: p.id,
        kind: "review",
        title: t.title,
        meta: `${p.name} · ${t.id} in review`,
        ticket: t.id
      });
    }
  }
  return out;
}
async function projectState(id) {
  const p = await get(id);
  if (!p) throw new Error("Unknown project");
  watch(p.id, p.path);
  const state = await readProject(p.id, p.path);
  try {
    const panes = await panesFor(p.path, p.name);
    return { ...state, panes, agent: rollup(panes) };
  } catch {
    return state;
  }
}
function handle(channel, fn) {
  ipcMain.handle(channel, async (_e, ...args) => {
    try {
      return { ok: true, data: await fn(...args) };
    } catch (err) {
      return { ok: false, error: err?.message || String(err) };
    }
  });
}
function register() {
  handle("projects:list", () => list());
  handle("projects:add", async () => {
    const res = await dialog.showOpenDialog(win, {
      properties: ["openDirectory"],
      title: "Add a harness project"
    });
    if (res.canceled || !res.filePaths[0]) return null;
    return add(res.filePaths[0]);
  });
  handle("projects:scan", async () => {
    const res = await dialog.showOpenDialog(win, {
      properties: ["openDirectory"],
      title: "Add every harness project in a folder"
    });
    if (res.canceled || !res.filePaths[0]) return [];
    return scan(res.filePaths[0]);
  });
  handle("projects:remove", (id) => remove(id));
  handle("projects:pickFolder", async (title) => {
    const res = await dialog.showOpenDialog(win, {
      properties: ["openDirectory", "createDirectory"],
      title: title || "Choose a folder"
    });
    return res.canceled ? null : res.filePaths[0];
  });
  handle("projects:init", async (dir2, kind) => {
    const skipped = await initProject(harnessCli(), dir2, kind);
    const project = await add(dir2);
    let workspace = "";
    try {
      workspace = await ensureWorkspace(dir2, project.name);
    } catch {
    }
    return { project, skipped, workspace };
  });
  handle("projects:create", async (parent, name, kind) => {
    const made = await createProject(harnessCli(), parent, name, kind);
    const project = await add(made);
    const steps = await prepareProject(made);
    let workspace = "";
    try {
      workspace = await ensureWorkspace(made, project.name);
    } catch {
    }
    return { project, steps, workspace };
  });
  handle("project:state", (id) => projectState(id));
  handle("project:attention", () => attention());
  handle("project:reveal", async (id) => {
    const p = await get(id);
    if (p) shell.openPath(p.path);
  });
  handle("ticket:move", async (id, ticket, to) => {
    const p = await get(id);
    if (!p) throw new Error("Unknown project");
    return moveTicket(p.path, ticket, to);
  });
  handle("ticket:new", async (id, title, type) => {
    const p = await get(id);
    if (!p) throw new Error("Unknown project");
    return newTicket(p.path, title, type);
  });
  handle("files:tree", async (id) => {
    const p = await get(id);
    if (!p) throw new Error("Unknown project");
    return tree(p.path);
  });
  handle("files:read", async (id, rel) => {
    const p = await get(id);
    if (!p) throw new Error("Unknown project");
    return read(p.path, rel);
  });
  handle("files:write", async (id, rel, text) => {
    const p = await get(id);
    if (!p) throw new Error("Unknown project");
    return write$1(p.path, rel, text);
  });
  handle("files:artifacts", async (id) => {
    const p = await get(id);
    if (!p) throw new Error("Unknown project");
    return artifacts(p.path);
  });
  handle("files:open", async (id, rel) => {
    const p = await get(id);
    if (!p) throw new Error("Unknown project");
    return shell.openPath(inside(p.path, rel));
  });
  handle("lavish:sessions", async () => {
    const projects = await list();
    return sessions(projects.map((p) => ({ id: p.id, path: p.path })));
  });
  handle("lavish:end", (file2) => end(file2));
  handle("herdr:status", () => ({
    running: installed(),
    installed: installed(),
    socket: socketPath()
  }));
  handle("terminal:open", async (id, cols, rows) => {
    const p = await get(id);
    if (!p) throw new Error("Unknown project");
    return open(win, p.id, p.path, p.name, cols, rows);
  });
  handle("terminal:write", (id, data) => {
    write(id, data);
    return true;
  });
  handle("terminal:resize", (id, cols, rows) => {
    resize(id, cols, rows);
    return true;
  });
  handle("herdr:pane", (paneId) => readPane(paneId));
  handle("herdr:panes", async () => {
    const projects = await list();
    return panesByProject(projects.map((p) => ({ id: p.id, path: p.path, name: p.name })));
  });
  handle("herdr:send", (paneId, text) => sendKeys(paneId, text));
  handle("herdr:workspace", async (id) => {
    const p = await get(id);
    if (!p) throw new Error("Unknown project");
    return ensureWorkspace(p.path, p.name);
  });
  handle("herdr:newPane", async (id) => {
    const p = await get(id);
    if (!p) throw new Error("Unknown project");
    return newPane(p.path, p.name);
  });
  handle("herdr:startAgent", (paneId, kind) => startAgent(paneId, kind));
  handle("preview:show", (bounds, url) => {
    const view = ensurePreview();
    view.setBounds({
      x: Math.round(bounds.x),
      y: Math.round(bounds.y),
      width: Math.round(bounds.width),
      height: Math.round(bounds.height)
    });
    if (url && view.webContents.getURL() !== url) void view.webContents.loadURL(url);
    return true;
  });
  handle("preview:hide", () => {
    hidePreview();
    return true;
  });
  handle("preview:navigate", (url) => {
    openInPreview(url);
    return true;
  });
  handle("preview:reload", () => {
    consoleLog.length = 0;
    ensurePreview().webContents.reload();
    return true;
  });
  handle("preview:back", () => {
    const wc = ensurePreview().webContents;
    if (wc.navigationHistory.canGoBack()) wc.navigationHistory.goBack();
    return true;
  });
  handle("preview:console", () => consoleLog.slice(-200));
  handle("preview:current", () => previewUrl);
  handle("preview:clear", () => {
    consoleLog.length = 0;
    return true;
  });
  handle("preview:devtools", () => {
    ensurePreview().webContents.openDevTools({ mode: "detach" });
    return true;
  });
  handle("theme:set", (mode) => {
    nativeTheme.themeSource = mode;
    return nativeTheme.shouldUseDarkColors;
  });
}
app.whenReady().then(() => {
  hideFromDock();
  register();
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});
app.on("window-all-closed", () => {
  for (const w of watchers.values()) void w.close();
  watchers.clear();
  detachAll();
  if (E2E || process.platform !== "darwin") app.quit();
});
