#!/usr/bin/env node
// The factory bridge: an Orbit ticket becomes a prompt in a tmux session, and every line the
// harness writes to its outbox becomes a comment on the right Orbit issue.
//
//   node bridge.mjs [--config <file>] [--once]
//
// One poll cycle per project, in this order: pick up new issues, tail the outbox, read
// replies on waiting issues, nudge an idle session that has work, report a silent session.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { createOrbit } from "./orbit.mjs";
import { createTmux, isIdlePrompt, oneLine, paneLines } from "./session.mjs";
import { readOutbox, dedupeKey } from "./outbox.mjs";
import { createRouter } from "./router.mjs";
import { createEvidenceSync } from "./evidence.mjs";
import { createBrowserUploader } from "./evidence-browser.mjs";

const TEN_MINUTES = 10 * 60 * 1000;
// Orbit's own limit on one attachment (orbit/lib/attachments-core.ts).
const MAX_ATTACHMENT = 25 * 1024 * 1024;
const KEEP_SENT = 5000;
const PROMPT =
  "This is an Orbit ticket. Grill it against this codebase, write the harness tickets it needs with ./factory ticket new, then build them to done. Put the Orbit key in each ticket's title. Work on a branch, never main, and push the branch when a ticket reaches in-review. Questions go through ./factory ticket wait.";
const EVIDENCE_PROMPT = "When evidence helps prove the result, save a screenshot, recording, or report under .factory/artifacts and select it with ./factory ticket evidence <id> <path> <description> before review. Selected files are uploaded as Orbit attachments. Do not select secrets or unrelated files. Media is optional; only claim an attachment after the bridge confirms it. Orbit can reject unsupported formats or files above 25 MB.";
const NUDGE = "./factory next - take it.";
const INBOX_TITLE = "Factory admin inbox";
const EMPTY_STATE = { me: null, issues: {}, checkouts: {}, projects: {}, sent: [] };

export function log(event, fields = {}) {
  process.stdout.write(JSON.stringify({ at: new Date().toISOString(), event, ...fields }) + "\n");
}

// ─────────────────────────────────────────── config and state

export function loadConfig(file) {
  const raw = JSON.parse(fs.readFileSync(file, "utf8"));
  if (!raw.orbitUrl) throw new Error("config: orbitUrl is missing");
  if (raw.projects) {
    throw new Error("config: `projects` is gone. Name one `inbox` project key and a `codebases` list (name, describe, session, checkout). See the README.");
  }
  if (!raw.inbox) throw new Error("config: inbox is missing");
  if (!Array.isArray(raw.codebases) || !raw.codebases.length) throw new Error("config: codebases is empty");
  for (const c of raw.codebases) {
    for (const k of ["name", "describe", "session", "checkout"]) {
      if (!c[k]) throw new Error(`config: codebase ${c.name || "?"} needs ${k}`);
    }
  }
  const tokenEnv = raw.orbitTokenEnv || "ORBIT_TOKEN";
  const token = process.env[tokenEnv];
  if (!token) throw new Error(`config: environment variable ${tokenEnv} is empty`);
  return {
    pollSeconds: 60,
    tmux: "tmux",
    stateFile: path.join(os.homedir(), ".factory-bridge", "state.json"),
    ...raw,
    token,
  };
}

function loadState(file) {
  try {
    return { ...structuredClone(EMPTY_STATE), ...JSON.parse(fs.readFileSync(file, "utf8")) };
  } catch {
    return structuredClone(EMPTY_STATE);
  }
}

function saveState(file, state) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file + ".tmp", JSON.stringify(state, null, 2) + "\n");
  fs.renameSync(file + ".tmp", file);
}

// ─────────────────────────────────────────── the harness checkout

// Every ticket on the checkout's board: id, title, status folder and full text.
function harnessTickets(checkout) {
  const dir = path.join(checkout, ".factory", "tickets");
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const status of fs.readdirSync(dir)) {
    const sub = path.join(dir, status);
    if (!fs.statSync(sub).isDirectory()) continue;
    for (const name of fs.readdirSync(sub)) {
      const m = name.match(/^([A-Z]\d{3})-.*\.md$/);
      if (!m) continue;
      const text = fs.readFileSync(path.join(sub, name), "utf8");
      const title = text.match(/^title:[ \t]*(.*?)[ \t]*$/m)?.[1] ?? "";
      out.push({ id: m[1], title, status, text });
    }
  }
  return out;
}

// The `- ` lines of one `## <name>` section of a ticket.
function sectionLines(text, name) {
  const m = text.match(new RegExp(`^## ${name}[ \\t]*\\n([\\s\\S]*?)(?=^## |(?![\\s\\S]))`, "m"));
  if (!m) return [];
  return m[1]
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.startsWith("- "));
}

// The checkout's branch and whether it is pushed, for the review comment. Empty when it is
// not a git checkout.
function branchLine(checkout) {
  const git = (args) => spawnSync("git", ["-C", checkout, ...args], { encoding: "utf8" });
  const branch = git(["rev-parse", "--abbrev-ref", "HEAD"]);
  if (branch.status !== 0) return "";
  const name = branch.stdout.trim();
  const ahead = git(["rev-list", "--count", `${name}@{upstream}..HEAD`]);
  const state = ahead.status !== 0 ? "not pushed" : ahead.stdout.trim() === "0" ? "pushed" : `${ahead.stdout.trim()} commits not pushed`;
  return `- branch ${name}, ${state}`;
}

const keyPattern = (key) => new RegExp(`(^|[^A-Z0-9-])${key}(?![A-Z0-9-])`, "i");

// Orbit names its statuses per project and reports the category apart, as statusCategory. Older
// Orbits returned the category as the status itself, so both spellings are read.
export const isDone = (issue) => (issue.statusCategory || issue.status) === "DONE";
export const isInReview = (issue) => /review/i.test(issue.status || "");

function peekNext(checkout) {
  // The CLI by its file, not the ./factory shim: a branch switch in a checkout that committed
  // the harness files takes the shim away, and the bridge must not go blind with it.
  const res = spawnSync(process.execPath, [".factory/cli.mjs", "next", "--peek", "--json"], { cwd: checkout, encoding: "utf8" });
  if (res.error) throw res.error;
  return JSON.parse(res.stdout);
}

// A filename from Orbit is a person's own text, so it is untrusted input to the file system: the
// base name alone, no separators, no leading dot, and never over a file already in the folder.
// Only the characters a path or a terminal cannot carry are replaced, so an Arabic or a Japanese
// name survives whole. The extension is kept when a long name is cut, because the agent reads it.
const UNSAFE = /[\\/:*?"<>|\x00-\x1f\x7f]+/g;
// One attachment, remembered against every checkout it now sits in.
function record(got, id, name, checkout, contentType) {
  const was = got[id] || { checkouts: [] };
  got[id] = { name, contentType, checkouts: [...new Set([...(was.checkouts || []), checkout])] };
}

export function safeName(raw, taken = () => false) {
  const clean = path.basename(String(raw || "")).replace(UNSAFE, "_").replace(/^\.+/, "_") || "file";
  const ext = path.extname(clean).slice(0, 16);
  const stem = clean.slice(0, clean.length - path.extname(clean).length).slice(0, 120 - ext.length) || "file";
  if (!taken(stem + ext)) return stem + ext;
  for (let n = 2; n < 1000; n++) {
    if (!taken(`${stem}-${n}${ext}`)) return `${stem}-${n}${ext}`;
  }
  return `${stem}-${Date.now()}${ext}`;
}

// ─────────────────────────────────────────── the bridge

export function createBridge({
  config,
  orbit = createOrbit({ url: config.orbitUrl, token: config.token }),
  tmux = createTmux(config.tmux),
  now = () => new Date(),
  hostname = os.hostname(),
  // Which codebase an inbox ticket belongs to: { codebase, confidence, reason }, codebase null
  // when unsure. The default asks headless Claude on this machine.
  router = createRouter(),
  uploadEvidence,
  readEvidence,
}) {
  const state = loadState(config.stateFile);
  const save = () => saveState(config.stateFile, state);
  const sent = new Set(state.sent);
  const remember = (key) => {
    sent.add(key);
    state.sent.push(key);
    if (state.sent.length > KEEP_SENT) state.sent.splice(0, state.sent.length - KEEP_SENT);
  };
  // The inbox is the one Orbit project the bridge reads. Each codebase keeps the inbox key so
  // the per-codebase steps below reach the admin inbox and the state the same way.
  const codebases = config.codebases.map((c) => ({ ...c, orbitProjectKey: config.inbox }));
  const checkoutState = (project) => (state.checkouts[project.checkout] ??= {});
  const projectState = (project) => (state.projects[project.orbitProjectKey] ??= {});
  const adminLabel = () => config.adminLabel || "factory-admin";
  const mappedIssues = (project) =>
    Object.entries(state.issues).filter(([, m]) => m.checkout === project.checkout);
  const evidenceSync = config.evidenceBrowser ? createEvidenceSync({
    state, save, now, read: readEvidence,
    upload: uploadEvidence || createBrowserUploader({ ...config.evidenceBrowser, orbitUrl: config.orbitUrl, orbit }),
    comment: (key, text) => orbit.comment(key, text),
  }) : null;
  if (evidenceSync) state.evidenceTickets ??= {};

  async function syncEvidence(project) {
    if (!evidenceSync) return;
    const tickets = harnessTickets(project.checkout);
    for (const entry of Object.values(state.evidenceTickets)) {
      if (entry.checkout !== project.checkout || state.issues[entry.key]?.checkout !== project.checkout) continue;
      const ticket = tickets.find((t) => t.id === entry.ticket);
      if (!ticket || !["in-review", "done"].includes(ticket.status)) continue;
      if (!keyPattern(entry.key).test(ticket.title)) {
        if (!entry.unmappedReported) {
          try {
            await orbit.comment(entry.key, `Evidence not attached for ${entry.ticket}: put ${entry.key} in the harness ticket title to confirm its destination.`);
            entry.unmappedReported = true;
            save();
          } catch {
            log("evidence-comment-failed", { key: entry.key, ticket: entry.ticket });
          }
        }
        continue;
      }
      delete entry.unmappedReported;
      await evidenceSync(entry);
    }
  }

  // The Orbit issue a harness ticket belongs to: the mapped key named in the ticket's title,
  // or the checkout's only open mapped issue when the title names none.
  function orbitKeyFor(project, ticketId) {
    const keys = mappedIssues(project).map(([key]) => key);
    const ticket = harnessTickets(project.checkout).find((t) => t.id === ticketId);
    const named = ticket && keys.find((key) => keyPattern(key).test(ticket.title));
    if (named) return named;
    const open = mappedIssues(project).filter(([, m]) => !m.done).map(([key]) => key);
    return open.length === 1 ? open[0] : null;
  }

  // Orbit's `labels` replaces the whole array, so read it first.
  async function setLabel(key, label, on) {
    const issue = await orbit.getIssue(key);
    const labels = (issue.labels || []).filter((l) => l !== label);
    if (on) labels.push(label);
    await orbit.update(key, { labels });
  }

  // The admin's place: every open issue in the project that carries the admin label, else one
  // "Factory admin inbox" issue the bridge creates once.
  async function adminComment(project, body) {
    const ps = projectState(project);
    const { issues } = await orbit.listIssues(project.orbitProjectKey);
    let targets = issues
      .filter((i) => !isDone(i) && (i.labels || []).includes(adminLabel()))
      .map((i) => i.key);
    if (!targets.length && ps.adminInbox) targets = [ps.adminInbox];
    if (!targets.length) {
      const created = await orbit.create({
        projectKey: project.orbitProjectKey,
        title: INBOX_TITLE,
        labels: [adminLabel()],
        description: "Questions for the admin, refused commands and silent sessions from the factory bridge land here.",
      });
      ps.adminInbox = created.key;
      save();
      log("inbox-created", { project: project.orbitProjectKey, key: created.key });
      targets = [created.key];
    }
    for (const key of targets) await orbit.comment(key, body);
  }

  // The project's own name for review, read once. Orbit matches the name against the workflow.
  const reviewNames = new Map();
  async function reviewStatus(project) {
    const key = project.orbitProjectKey;
    if (!reviewNames.has(key)) {
      const { statuses = [] } = await orbit.project(key);
      reviewNames.set(key, statuses.find((s) => /review/i.test(s.name))?.name || "In Review");
    }
    return reviewNames.get(key);
  }

  async function pickUp() {
    const ps = projectState({ orbitProjectKey: config.inbox });
    const { issues, truncated } = await orbit.listIssues(config.inbox, ps.updatedSince);
    if (truncated) log("truncated", { project: config.inbox });
    let newest = ps.updatedSince || "";
    for (const issue of issues) {
      if (issue.updatedAt > newest) newest = issue.updatedAt;
      const known = state.issues[issue.key];
      if (known) {
        known.status = issue.status;
        known.done = isDone(issue);
        continue;
      }
      // A fresh state must not re-type work that is already in review or done: only what still
      // waits to be built is picked up.
      if (isDone(issue) || isInReview(issue) || (issue.labels || []).includes(adminLabel())) continue;
      const full = await orbit.getIssue(issue.key);
      const answer = await router(full, codebases);
      const project = codebases.find((c) => c.name === answer.codebase);
      if (project) {
        await startOn(full, project, `Routed to ${project.name}: ${answer.reason.replace(/\.+$/, "")}`);
      } else {
        const posted = await orbit.comment(issue.key, `Which codebase is this for? Reply with one of: ${names()}. ${answer.reason}`);
        await setLabel(issue.key, "waiting-on-requester", true);
        state.issues[issue.key] = {
          project: config.inbox,
          codebase: null,
          session: null,
          checkout: null,
          status: issue.status,
          done: false,
          cursor: posted?.id || null,
          waiting: "requester",
        };
        save();
        log("route-asked", { key: issue.key, reason: answer.reason });
      }
    }
    ps.updatedSince = newest || undefined;
    save();
  }

  const names = () => codebases.map((c) => c.name).join(", ");
  // The codebase a person names in a comment, by name as a whole word.
  const namedCodebase = (body) => codebases.find((c) => new RegExp(`(^|[^a-z0-9-])${c.name}(?![a-z0-9-])`, "i").test(body));

  // The brief goes into the codebase's session, and the ticket says where it went.
  // Files a person attached in Orbit, brought down into the checkout so the agent can open them.
  // A screenshot or a design is part of the requirement, and a terminal session cannot see an
  // Orbit page. Only READY files come down; a file already in this checkout is left alone, so a
  // second cycle downloads nothing and a re-route fetches into the new checkout.
  // It records what it fetched under `state.inbox`, never under `state.issues`: an entry there
  // marks an issue as already picked up, and a half-written one would lose the ticket for ever.
  // It never throws, so a refused `attachment.list` cannot stop the pickup of every other ticket.
  async function syncInbox(key, project) {
    const got = ((state.inbox ??= {})[key] ??= {});
    const rel = path.join(".factory", "inbox", key);
    const dir = path.join(project.checkout, rel);
    const fresh = [];
    const failed = [];
    let rows;
    try {
      rows = await orbit.attachments(key);
    } catch (err) {
      log("error", { key, step: "syncInbox", message: err.message });
      await orbit.comment(key, `I could not read the files attached to this ticket: ${err.message}. Work goes on from the text alone. Describe what the file shows in a comment.`).catch(() => {});
      return [];
    }
    for (const row of rows) {
      if (row.status !== "READY") continue;
      const type = row.contentType || "unknown type";
      // Already in this checkout, so a re-route back fetches no second copy. The brief still
      // names it: the file is there, and the session being told is a new one.
      if ((got[row.id]?.checkouts || []).includes(project.checkout)) {
        fresh.push({ path: path.join(rel, got[row.id].name), contentType: got[row.id].contentType || type });
        continue;
      }
      // Orbit's own cap. It measures what the uploader declared, so the bytes are checked too.
      if (row.size > MAX_ATTACHMENT) {
        log("skipped", { key, step: "syncInbox", attachment: row.filename, size: row.size });
        failed.push(`${row.filename} (over ${MAX_ATTACHMENT / 1024 / 1024} MB)`);
        continue;
      }
      fs.mkdirSync(dir, { recursive: true });
      // A person's files are not project source: git never sees this folder.
      fs.writeFileSync(path.join(dir, ".gitignore"), "*\n");
      // A file already here with the same size is the same file: this survives a lost state
      // file, and a re-route back to a checkout that still holds it.
      const plain = safeName(row.filename);
      const here = path.join(dir, plain);
      if (fs.existsSync(here) && fs.statSync(here).size === row.size) {
        record(got, row.id, plain, project.checkout, type);
        fresh.push({ path: path.join(rel, plain), contentType: type });
        continue;
      }
      let file;
      try {
        file = await orbit.download(row.id);
      } catch (err) {
        log("error", { key, step: "syncInbox", attachment: row.filename, message: err.message });
        failed.push(row.filename);
        continue;
      }
      if (file.bytes.length > MAX_ATTACHMENT) {
        log("skipped", { key, step: "syncInbox", attachment: row.filename, size: file.bytes.length });
        failed.push(`${row.filename} (over ${MAX_ATTACHMENT / 1024 / 1024} MB)`);
        continue;
      }
      const name = safeName(file.filename || row.filename, (n) => fs.existsSync(path.join(dir, n)));
      fs.writeFileSync(path.join(dir, name), file.bytes);
      record(got, row.id, name, project.checkout, type);
      fresh.push({ path: path.join(rel, name), contentType: type });
    }
    save();
    if (fresh.length) log("inbox-files", { key, files: fresh.map((f) => f.path) });
    if (failed.length) {
      await orbit.comment(key, `I could not download ${failed.join(", ")}. The rest of the ticket is being worked on. Re-attach the file, or describe it in a comment.`).catch(() => {});
    }
    return fresh;
  }

  // The paths are relative to the checkout, so the agent opens them with its own file tools.
  const filesPrompt = (files) =>
    files.length
      ? `The requester attached ${files.length === 1 ? "a file" : `${files.length} files`}, already downloaded into this checkout: ${files.map((f) => `${f.path} (${f.contentType})`).join(", ")}. Read every one of them before you plan. `
      : "";

  async function startOn(full, project, note) {
    const files = await syncInbox(full.key, project);
    tmux.type(project.session, oneLine(`Orbit ticket ${full.key}: ${full.title}\n\n${full.description || ""}\n\n${filesPrompt(files)}${PROMPT}${evidenceSync ? ` ${EVIDENCE_PROMPT}` : ""}`));
    const posted = await orbit.comment(full.key, `${note}. Picked up by the factory runner on ${hostname}, session ${project.session}.`);
    await setLabel(full.key, `codebase:${project.name}`, true);
    state.issues[full.key] = {
      ...(state.issues[full.key] || {}),
      project: config.inbox,
      codebase: project.name,
      session: project.session,
      checkout: project.checkout,
      status: full.status,
      done: false,
      cursor: posted?.id || state.issues[full.key]?.cursor || null,
      waiting: null,
      pickedAt: now().toISOString(),
    };
    checkoutState(project).lastOutboxAt ??= now().toISOString();
    save();
    log("pickup", { key: full.key, codebase: project.name, session: project.session });
  }

  // Every new comment by a person on an open inbox ticket, read once per cycle. "route to
  // <name>" moves the ticket. A ticket the router could not place starts where the person names.
  // A ticket that waits on an answer gets the answer typed into its session.
  async function readComments() {
    for (const [key, m] of Object.entries(state.issues)) {
      if (m.done || m.project !== config.inbox) continue;
      const comments = await orbit.comments(key, m.cursor);
      let answered = false;
      for (const c of comments) {
        m.cursor = c.id;
        if (c.authorName === state.me.name) continue;
        const moveTo = c.body.match(/\broute (?:it )?to\s+([a-z0-9-]+)/i)?.[1];
        if (moveTo || !m.codebase) {
          const project = moveTo ? codebases.find((p) => p.name.toLowerCase() === moveTo.toLowerCase()) : namedCodebase(c.body);
          if (!project) {
            const posted = await orbit.comment(key, `I do not know that codebase. Reply with one of: ${names()}.`);
            m.cursor = posted?.id || m.cursor;
            continue;
          }
          if (project.name === m.codebase) continue;
          if (m.codebase) await reroute(key, m, project, c.authorName);
          else {
            await setLabel(key, "waiting-on-requester", false);
            await startOn(await orbit.getIssue(key), project, `Routed to ${project.name} by ${c.authorName}`);
          }
          break;
        }
        if (!m.waiting) continue;
        const answer = c.body.trim().replace(/\.$/, "");
        // A person often answers with a screenshot. Whatever they attached since the pickup comes
        // down now, so the answer and its files reach the session together.
        const files = await syncInbox(key, { checkout: m.checkout, name: m.codebase, session: m.session });
        tmux.type(m.session, oneLine(`Answer from the ${m.waiting} on ${key}: ${answer}. ${filesPrompt(files)}Continue: ./factory next.`));
        answered = true;
        log("answer", { key, session: m.session, comment: c.id });
      }
      if (answered) {
        await setLabel(key, `waiting-on-${m.waiting}`, false);
        m.waiting = null;
      }
      save();
    }
  }

  // The old session drops the ticket, the new one gets the brief, the ticket says so.
  async function reroute(key, m, project, who) {
    tmux.type(
      m.session,
      oneLine(`Orbit ticket ${key} moved to the ${project.name} codebase. Stop work on it, move its harness tickets to cancelled with the reason "routed to ${project.name}", and run ./factory next.`),
    );
    await setLabel(key, `codebase:${m.codebase}`, false);
    if (m.waiting) await setLabel(key, `waiting-on-${m.waiting}`, false);
    log("reroute", { key, from: m.codebase, to: project.name, by: who });
    await startOn(await orbit.getIssue(key), project, `Re-routed to ${project.name} by ${who}`);
  }

  async function deliver(project, line) {
    const key = line.kind === "refused" ? null : orbitKeyFor(project, line.ticket);
    if (line.kind !== "refused" && !key) {
      log("unmapped", { checkout: project.checkout, kind: line.kind, ticket: line.ticket });
      return;
    }
    switch (line.kind) {
      case "question": {
        const to = line.to === "admin" ? "admin" : "requester";
        const body =
          to === "admin" ? `Question for the admin (${key}): ${line.text}` : `Question for the requester: ${line.text}`;
        const posted = await orbit.comment(key, body);
        await setLabel(key, `waiting-on-${to}`, true);
        state.issues[key].waiting = to;
        state.issues[key].cursor = posted?.id || state.issues[key].cursor;
        if (to === "admin") await adminComment(project, body);
        break;
      }
      case "report": {
        const bullets = (line.bullets || []).map((b) => `- ${b}`);
        await orbit.comment(key, [`Progress: ${line.asked || ""}`.trimEnd(), ...bullets].join("\n"));
        break;
      }
      case "status": {
        const tickets = harnessTickets(project.checkout);
        const ticket = tickets.find((t) => t.id === line.ticket);
        const evidence = ticket ? sectionLines(ticket.text, "Evidence") : [];
        if (line.to === "in-review") {
          await orbit.update(key, { status: await reviewStatus(project) });
          const branch = branchLine(project.checkout);
          await orbit.comment(key, ["In review. Evidence:", ...(evidence.length ? evidence : ["- none listed"]), ...(branch ? [branch] : [])].join("\n"));
        } else if (line.to === "done") {
          const count = tickets.filter((t) => keyPattern(key).test(t.title)).length;
          await orbit.comment(key, `Done: ${evidence.length} evidence files${evidenceSync ? " recorded; attachment results follow separately" : ""}, ${count} harness tickets.`);
        }
        break;
      }
      case "refused":
        // The command can hold a secret. Its first word and the rule say enough.
        await adminComment(project, `Refused in session ${project.session}: ${String(line.command || "").trim().split(/\s+/)[0]} (rule: ${line.rule})`);
        break;
      default:
        log("unknown-kind", { checkout: project.checkout, kind: line.kind });
    }
    log("delivered", { checkout: project.checkout, kind: line.kind, ticket: line.ticket, key });
  }

  async function tailOutbox(project) {
    const cs = checkoutState(project);
    const file = path.join(project.checkout, ".factory", "state", "outbox.jsonl");
    const { lines, offset } = readOutbox(file, cs.offset || 0);
    for (const line of lines) {
      if (evidenceSync && line.kind === "status" && ["in-review", "done"].includes(line.to)) {
        const key = orbitKeyFor(project, line.ticket);
        if (key) {
          state.evidenceTickets[JSON.stringify([project.checkout, key, line.ticket])] = { checkout: project.checkout, key, ticket: line.ticket };
          save();
        }
      }
      const id = dedupeKey(line);
      if (sent.has(id)) {
        log("duplicate", { checkout: project.checkout, kind: line.kind, ticket: line.ticket });
        continue;
      }
      cs.lastOutboxAt = line.at || now().toISOString();
      cs.silenceReportedAt = null;
      try {
        await deliver(project, line);
      } catch (err) {
        // Orbit refused it. A retry gets the same answer and repeats whatever went out before the
        // refusal, so say it once and move on. Anything else - Orbit down, the network - retries.
        if (!(err.status >= 400 && err.status < 500)) throw err;
        log("gave-up", { checkout: project.checkout, kind: line.kind, ticket: line.ticket, message: err.message });
        await adminComment(project, `Orbit refused the ${line.kind} for ${line.ticket || `session ${project.session}`}: ${err.message}`).catch(
          (e) => log("error", { checkout: project.checkout, step: "gave-up-note", message: e.message }),
        );
      }
      remember(id);
      save();
    }
    cs.offset = offset;
    save();
  }

  async function keepGoing(project) {
    const cs = checkoutState(project);
    if (cs.lastNudgeAt && now() - new Date(cs.lastNudgeAt) < TEN_MINUTES) return;
    if (peekNext(project.checkout).action !== "implement") return;
    // Busy while OpenCode shows "esc interrupt"; idle on a prompt character, or on OpenCode's
    // status bar, whose shape changes once the context counter appears.
    const pane = tmux.capture(project.session);
    if (/esc interrupt/.test(pane)) return;
    if (!isIdlePrompt(paneLines(pane).at(-1) || "") && !/ctrl\+p|\/status|Build · /.test(pane)) return;
    tmux.type(project.session, NUDGE);
    cs.lastNudgeAt = now().toISOString();
    save();
    log("nudge", { session: project.session });
  }

  async function watchSilence(project) {
    const cs = checkoutState(project);
    const active = mappedIssues(project).some(([, m]) => !m.done);
    if (!active || !cs.lastOutboxAt || cs.silenceReportedAt) return;
    if (now() - new Date(cs.lastOutboxAt) < TEN_MINUTES) return;
    // The pane can hold a secret, so none of it goes to Orbit.
    await adminComment(project, `No report and no question from session ${project.session} for 10 minutes. Open the session on the runner to see why.`);
    cs.silenceReportedAt = now().toISOString();
    save();
    log("silence", { session: project.session });
  }

  async function runOnce() {
    if (!state.me) {
      const who = await orbit.whoami();
      state.me = { id: who.user.id, name: who.user.name };
      save();
    }
    for (const step of [pickUp, readComments]) {
      try {
        await step();
      } catch (err) {
        log("error", { project: config.inbox, step: step.name, message: err.message });
      }
    }
    for (const project of codebases) {
      for (const step of [tailOutbox, syncEvidence, keepGoing, watchSilence]) {
        try {
          await step(project);
        } catch (err) {
          log("error", { codebase: project.name, step: step.name, message: err.message });
        }
      }
    }
  }

  return { runOnce, state };
}

// ─────────────────────────────────────────── main

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const at = args.indexOf("--config");
  const file = at >= 0 ? args[at + 1] : path.join(os.homedir(), ".factory-bridge", "config.json");
  let bridge;
  let config;
  try {
    config = loadConfig(file);
    bridge = createBridge({ config });
  } catch (err) {
    log("fatal", { message: err.message });
    process.exit(1);
  }
  let running = true;
  const stop = () => {
    running = false;
    log("stopping");
  };
  process.on("SIGTERM", stop);
  process.on("SIGINT", stop);
  log("start", { config: file, inbox: config.inbox, codebases: config.codebases.map((c) => c.name), once: args.includes("--once") });
  do {
    try {
      await bridge.runOnce();
    } catch (err) {
      log("error", { step: "runOnce", message: err.message });
      if (args.includes("--once")) process.exit(1);
    }
    if (args.includes("--once")) break;
    await new Promise((resolve) => setTimeout(resolve, config.pollSeconds * 1000));
  } while (running);
}
