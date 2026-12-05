// ─────────────────────────────────────────── frontmatter

const FRONT_RE = /^---(?:\r\n?|\n)([\s\S]*?)(?:\r\n?|\n)---(?:\r\n?|\n)?/;

function parseFrontmatter(text) {
  // A ticket saved on Windows ends its lines in CRLF, an old Mac editor in CR alone, and is the same ticket.
  const m = text.match(FRONT_RE);
  if (!m) return { data: {}, body: text };
  const data = {};
  for (const line of m[1].split(/\r\n?|\n/)) {
    const kv = line.match(/^([A-Za-z][\w-]*):\s*(.*)$/);
    if (!kv) continue;
    let value = kv[2].trim();
    if (value.startsWith("[") && value.endsWith("]")) {
      value = value
        .slice(1, -1)
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
    }
    data[kv[1]] = value;
  }
  return { data, body: text.slice(m[0].length) };
}

/** A value that becomes one line of a file. A newline in it would write a second line - a
 *  second `id:` in a ticket's frontmatter, a forged entry - so it is refused (audit C6). */
function oneLine(value, what) {
  if (/[\r\n]/.test(String(value ?? ""))) fail("bad-args", `${what} must be one line; it has a line break`);
  return value;
}

function asList(value) {
  if (Array.isArray(value)) return value;
  if (typeof value === "string" && value.trim()) return [value.trim()];
  return [];
}

// ─────────────────────────────────────────── tickets

/** Who a ticket belongs to. Blank, missing, or the literal word means the agent; anything
 *  else is a person's name, and the work is theirs. */
function ownerOf(data) {
  const owner = String(data.owner || "").trim();
  // "Agent" is the agent too, not a person of that name (audit CLI-M6).
  return !owner || owner.toLowerCase() === AGENT_OWNER ? AGENT_OWNER : owner;
}

/** Which agent session is running this command. `owner` says which person holds a ticket;
 *  this says which session is building it, and `next --session` reads it back so a ticket one
 *  session is building is not the ticket another session's stop hook is told to finish.
 *  FACTORY_SESSION is for any host; Claude Code sets CLAUDE_CODE_SESSION_ID, Codex sets
 *  CODEX_SESSION_ID and cursor-agent sets CURSOR_CONVERSATION_ID for every command a session
 *  runs, and each host's stop hook receives the same id. Empty when none is set. */
function sessionIdentity() {
  // Codex and Cursor before Claude: Claude Code's Codex plugin starts Codex inside a Claude
  // session, and the commands Codex runs then carry both ids. The inner host is the one building.
  const env = process.env;
  return safeSession(env.FACTORY_SESSION || env.CODEX_SESSION_ID || env.CURSOR_CONVERSATION_ID || env.CLAUDE_CODE_SESSION_ID || "");
}

/** A session id names files under .factory/state and a line in a ticket, so it is one plain
 *  word: no path separator, no `..`, no newline. Found by `next --session "x/../../../f"`
 *  deleting a file outside the state folder. */
function safeSession(given) {
  const id = String(given).trim();
  if (id && (!/^[\w.:-]+$/.test(id) || id.includes(".."))) {
    fail("bad-session", `session id ${JSON.stringify(id)} may hold only letters, digits, '.', ':', '_' and '-', and no '..'`);
  }
  return id;
}

// A session proves it is alive by running factory commands: each one touches its heartbeat.
// An in-progress ticket whose session has no heartbeat for this long is free work again.
const HEARTBEAT_STALE_MS = 30 * 60_000;

// Each git worktree has its own .factory/state, but one session in one checkout and another in
// a second worktree can still take the same ticket. So heartbeats, claims and the board lock
// live in the git folder that every worktree of the repository shares, under the project's
// path in the repository. A project with no git keeps them in .factory/state.
const SHARED = new Map();
function sharedDir(root) {
  if (SHARED.has(root)) return SHARED.get(root);
  let dir = path.join(root, HOME, "state");
  const git = spawnSync("git", ["rev-parse", "--git-common-dir", "--show-prefix"], { cwd: root, encoding: "utf8", timeout: 5_000 });
  const [common, prefix = ""] = git.status === 0 ? git.stdout.split("\n").map((s) => s.trim()) : [];
  if (common) dir = path.join(path.resolve(root, common), "factory", encodeURIComponent(prefix.replace(/\/$/, "")) || "root");
  SHARED.set(root, dir);
  return dir;
}

function heartbeatFile(root, session) {
  return path.join(sharedDir(root), "heartbeat", session);
}

function beat(root, session = sessionIdentity()) {
  if (!session) return;
  try {
    fs.mkdirSync(path.dirname(heartbeatFile(root, session)), { recursive: true });
    fs.writeFileSync(heartbeatFile(root, session), new Date().toISOString() + "\n");
  } catch {}
}

/** Milliseconds since the session last ran a command here, or null when it never did. A
 *  hook of an older harness still writes the heartbeat into .factory/state, so that file
 *  counts too. */
function heartbeatAge(root, session) {
  const ages = [heartbeatFile(root, session), path.join(root, HOME, "state", "heartbeat", session)].map((file) => {
    try {
      return Date.now() - fs.statSync(file).mtimeMs;
    } catch {
      return null;
    }
  }).filter((age) => age !== null);
  return ages.length ? Math.min(...ages) : null;
}

function sessionAlive(root, session) {
  const age = heartbeatAge(root, session);
  return age !== null && age < HEARTBEAT_STALE_MS;
}

/** Remove one path inside a folder of the project, and nothing else. The path must resolve
 *  under that folder, and no part of it from the project root down may be a symbolic link,
 *  so a delete never follows a link out of the project. A link itself is removed as a link. */
function removeInside(root, folder, rel) {
  const base = path.resolve(root, folder);
  const target = path.resolve(base, rel);
  if (!target.startsWith(base + path.sep)) return false;
  let at = path.resolve(root);
  for (const part of path.relative(at, path.dirname(target)).split(path.sep).filter(Boolean)) {
    at = path.join(at, part);
    try {
      if (fs.lstatSync(at).isSymbolicLink()) return false;
    } catch {
      return false;
    }
  }
  if (DRY_RUN) return true;
  fs.rmSync(target, { recursive: true, force: true });
  return true;
}

// The scratch files of a session carry its id. A session with no heartbeat for 7 days ended,
// and its files only fill the folder. A file of a live session, or with no session id, stays.
const SCRATCH = /^(?:goal-done|goal-all|keep-going(?:-said|-board|-bg|-jobs|-checked|-turn|-old)?|verify-reminder|notified|brief-said|compactions)-(.+)$/;
const SCRATCH_DEAD_MS = 7 * 24 * 60 * 60_000;
function deadScratch(root) {
  const dir = path.join(root, HOME, "state");
  let names = [];
  try {
    names = fs.readdirSync(dir);
  } catch {}
  return names.filter((name) => {
    const session = (name.match(SCRATCH) || [])[1];
    if (!session || session === "session") return false;
    let age = heartbeatAge(root, session);
    try {
      if (age === null) age = Date.now() - fs.lstatSync(path.join(dir, name)).mtimeMs;
    } catch {
      return false;
    }
    return age >= SCRATCH_DEAD_MS;
  }).map((name) => `${PATHS.state}${name}`);
}

/** The hand copies of earlier roll-outs, update-backup-<date>-<version>. update keeps one. */
function oldBackups(root) {
  try {
    return fs.readdirSync(path.join(root, HOME, "state")).filter((name) => /^update-backup-/.test(name)).map((name) => `${PATHS.state}${name}`);
  } catch {
    return [];
  }
}

/** Before update changes a project, it copies the harness files it can replace to
 *  .factory/state/update-backup/, in place of the earlier backup. */
function backupHarness(root) {
  removeInside(root, PATHS.state, "update-backup");
  const rels = [PATHS.cli, PATHS.version, "factory", "CLAUDE.md", ".claude/settings.json"];
  const walk = (dir, rel) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) walk(path.join(dir, e.name), r);
      else if (!r.startsWith(`${HOME}/`) || r.startsWith(`${HOME}/hooks/`)) rels.push(r);
    }
  };
  if (haveTemplates()) walk(templateRoot(), "");
  const into = path.join(root, HOME, "state", "update-backup");
  for (const rel of rels) {
    const from = path.join(root, rel);
    try {
      if (!fs.lstatSync(from).isFile()) continue;
    } catch {
      continue;
    }
    fs.mkdirSync(path.dirname(path.join(into, rel)), { recursive: true });
    fs.copyFileSync(from, path.join(into, rel));
  }
}

/** Every session id the environment names. A child agent runs with its parent's id beside its
 *  own (a Codex child inside a Claude session), so a ticket that its parent holds is its own. */
function envSessions() {
  const env = process.env;
  return new Set(
    [env.FACTORY_SESSION, env.CODEX_SESSION_ID, env.CURSOR_CONVERSATION_ID, env.CLAUDE_CODE_SESSION_ID]
      .map((id) => String(id || "").trim())
      .filter((id) => id && safeSession(id)),
  );
}

// A claim says which session holds a ticket, in the shared folder, so every worktree sees it.
// `next` writes one for the ticket it hands out ("next"), and a move to in-progress or in-review
// writes one for the ticket's session ("move"). The ticket's `session:` field stays the record
// in its own checkout; the claim tells the other checkouts. A claim of a session with no
// heartbeat for 30 minutes holds nothing, and a claim by next that no move followed holds
// nothing after 30 minutes.
function claimFile(root, id) {
  return path.join(sharedDir(root), "claims", `${id.toUpperCase()}.json`);
}

function readClaim(root, id) {
  try {
    const claim = JSON.parse(fs.readFileSync(claimFile(root, id), "utf8"));
    return claim && typeof claim.session === "string" ? claim : null;
  } catch {
    return null;
  }
}

function writeClaim(root, id, session, by) {
  const file = claimFile(root, id);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify({ session, by, checkout: root, at: new Date().toISOString(), host: hostOf() }) + "\n");
}

/** The host whose session runs this command, in the order of sessionIdentity: codex, cursor,
 *  claude, or unknown. status names it for a session that stopped by an error (F138). */
function hostOf() {
  const env = process.env;
  return env.CODEX_SESSION_ID ? "codex" : env.CURSOR_CONVERSATION_ID ? "cursor" : env.CLAUDE_CODE_SESSION_ID ? "claude" : "unknown";
}

function dropClaim(root, id) {
  fs.rmSync(claimFile(root, id), { force: true });
}

/** The live session that holds this ticket, or null. */
function holderOf(root, ticket) {
  if (!OPEN_STATUSES.includes(ticket.status)) return null;
  if ((ticket.status === "in-progress" || ticket.status === "in-review") && ticket.session && sessionAlive(root, ticket.session)) return ticket.session;
  const claim = readClaim(root, ticket.id);
  if (!claim || !sessionAlive(root, claim.session)) return null;
  if (claim.by === "next") return Date.now() - Date.parse(claim.at) < HEARTBEAT_STALE_MS ? claim.session : null;
  // A move claim speaks for the board of another checkout. In its own checkout the file is the
  // record, and the file says nobody holds the ticket.
  return claim.checkout !== root ? claim.session : null;
}

// The session that lost a ticket hears it at its next command, from this file.
function takenFile(root, session) {
  return path.join(sharedDir(root), "taken", session);
}

function noteTaken(root, from, id, by) {
  if (!from) return;
  try {
    fs.mkdirSync(path.dirname(takenFile(root, from)), { recursive: true });
    fs.appendFileSync(takenFile(root, from), JSON.stringify({ item: id, by: by || "a person", at: new Date().toISOString() }) + "\n");
  } catch {}
}

function sayTaken(root) {
  for (const session of envSessions()) {
    let text = "";
    try {
      text = fs.readFileSync(takenFile(root, session), "utf8");
      fs.rmSync(takenFile(root, session), { force: true });
    } catch {
      continue;
    }
    for (const line of text.split("\n").filter(Boolean)) {
      try {
        const t = JSON.parse(line);
        process.stderr.write(`warning: ${t.item} was taken by ${t.by} at ${t.at}. Stop your work on it and run ${FACTORY} next.\n`);
      } catch {}
    }
  }
}

/** Is this ticket the asking agent's to take? `as` is who is asking - a session that
 *  claimed work under its own name passes it and gets its own ticket back, while every
 *  other session walks past. Without it, only work left with the agent is takeable. */
function mine(ticket, as) {
  const owner = ticket.owner.toLowerCase();
  return owner === AGENT_OWNER || (as ? owner === String(as).trim().toLowerCase() : false);
}

function readTickets(root) {
  const tickets = [];
  for (const status of ALL_STATUSES) {
    const dir = path.join(root, HOME, "tickets", status);
    if (!fs.existsSync(dir)) continue;
    for (const file of fs.readdirSync(dir).sort()) {
      if (!file.endsWith(".md")) continue;
      const full = path.join(dir, file);
      let text;
      try {
        text = fs.readFileSync(full, "utf8");
      } catch (e) {
        // A concurrent move can take a file between readdir and read. A vanished file is
        // a board mid-move, not a broken board, so a reader walks past it.
        if (e.code === "ENOENT") continue;
        throw e;
      }
      const { data } = parseFrontmatter(text);
      const id = data.id || file.split("-")[0];
      // An empty file or a file with no id is not work (an empty file, a merge leftover).
      if (!/^[A-Z]\d{3,}$/i.test(String(id))) continue;
      tickets.push({
        id,
        // A title in brackets is a title, not a list (audit CLI-L10).
        title: Array.isArray(data.title) ? `[${data.title.join(", ")}]` : data.title || "",
        milestone: data.milestone || null,
        blockedBy: asList(data["blocked-by"]),
        // What this ticket needs from a person. `blocked-by` can only name another
        // ticket, so without this field a real human dependency - a credential, a
        // decision, an account - has nowhere to live and the agent has to express it
        // by ending its turn, which the stop hook then fights.
        waitingOn: String(data["waiting-on"] || "").trim(),
        // What the agent tried before the step went to the user: `ticket wait --tried`.
        tried: String(data.tried || "").trim(),
        // What the work is, said with the question: `ticket wait --context` (C046).
        context: String(data.context || "").trim(),
        // F120: how to reverse the default, and when the wait started: `ticket wait --undo`.
        undo: String(data.undo || "").trim(),
        waitingSince: String(data["waiting-since"] || "").trim(),
        // F126: why the wait needs the user (one of NEEDS_REASONS), and the options of its card.
        needs: String(data.needs || "").trim(),
        options: String(data.options || "").split(" | ").map((s) => s.trim()).filter(Boolean),
        // F126: the session that recorded the wait. The stop hook compares it with its own.
        askedBy: String(data["asked-by"] || "").trim(),
        // F128: what occurs on yes (a yes-no card), the recommended choice, and why a question
        // with --needs other fits none of the 7 reasons.
        yes: String(data.yes || "").trim(),
        recommend: String(data.recommend || "").trim(),
        why: String(data.why || "").trim(),
        // F128: the user said not yet: the ticket is parked from this time, and its card is kept
        // in parked-* fields. The user said no to a question while the work was started.
        parked: String(data.parked || "").trim(),
        saidNo: String(data["said-no"] || "").trim(),
        saidNoTold: String(data["said-no-told"] || "").trim(),
        // F128 round 1: the user answered in their own words. next tells the agent one time.
        userWords: String(data["user-words"] || "").trim(),
        userWordsTold: String(data["user-words-told"] || "").trim(),
        parkedQuestion: String(data["parked-waiting-on"] || "").trim(),
        parkedBy: String(data["parked-by"] || "").trim(),
        parkedBlocker: String(data["parked-blocker"] || "").trim(),
        // F129: the person or team that the wait needs, and when an agent last checked an old card.
        blocker: String(data.blocker || "").trim(),
        rechecked: String(data.rechecked || "").trim(),
        // Who holds this ticket. A session that claims work and records nothing is how a
        // board hands the same item to two agents at once, and how a hook that has already
        // spoken about it once goes silent for a day.
        owner: ownerOf(data),
        // Which session is building it, recorded by `ticket move <id> in-progress`. Empty on a
        // ticket moved with no session identity in the environment.
        session: String(data.session || "").trim(),
        // The brief lines this ticket serves, uppercased: R1, R3, or OUTSIDE.
        serves: asList(data.serves).flatMap((s) => String(s).split(",")).map((s) => s.trim().toUpperCase()).filter(Boolean),
        // The folders and files this ticket changes, from the project root: `touches:`.
        touches: asList(data.touches).flatMap((s) => String(s).split(",")).map((s) => s.trim()).filter(Boolean),
        // M27: the version that made the ticket (the owner checks apply from it), the proof that
        // the user wants (screenshot, video or none), and the Later mark with its reason.
        made: String(data.made || "").trim(),
        proof: PROOF_KINDS.includes(String(data.proof || "").trim().toLowerCase()) ? String(data.proof).trim().toLowerCase() : "",
        later: String(data.later || "").trim(),
        laterWhy: String(data["later-why"] || "").trim(),
        // M28: a ticket in review waits for a live proof by an agent (proof) or for the owner's try
        // (user). Any other value, and no value, is proof. A ticket from before version 90 with no
        // value is old: one push of next names it. A ticket that waits on a login of the access
        // list. A bug that breaks live use, free of the limit of milestones in work.
        reviewWaits: reviewKind(data),
        reviewOld: reviewOld(data),
        reviewWhy: String(data["review-why"] || "").trim(),
        reviewSince: String(data["review-since"] || "").trim(),
        login: String(data.login || "").trim(),
        loginSince: String(data["login-since"] || "").trim(),
        breaksLive: /^(yes|true)$/i.test(String(data["breaks-live"] || "").trim()),
        status,
        file,
        path: path.relative(root, full),
      });
    }
  }
  return tickets;
}

/** How much work this board is carrying. Cancelled tickets are in neither number: they are
 *  not waiting to be built and they were never shipped, so counting them either way would
 *  make one of the two figures a lie. */
function boardCounts(tickets) {
  return {
    open: tickets.filter((t) => OPEN_STATUSES.includes(t.status)).length,
    done: tickets.filter((t) => t.status === "done").length,
  };
}

// An order that matters belongs in `blocked-by`, where `next` and the stop hook can
// read it. Written as prose in the body it binds nobody but the agent that wrote it -
// which is how a ticket with `blocked-by: []` gets talked out of being built. So a
// body that names another ticket next to an ordering word, and does not name it in
// `blocked-by`, is reported at the moment the work is handed out.
const ORDERING = /\b(sequence[ds]?|order(?:ed|ing)?|after|before|behind|follow(?:s|ing)?|once|until|first|then)\b/i;

function orderingProse(root, ticket) {
  let body;
  try {
    body = parseFrontmatter(fs.readFileSync(path.join(root, ticket.path), "utf8")).body;
  } catch {
    return null;
  }
  const declared = new Set(ticket.blockedBy.map((b) => b.toUpperCase()));
  const found = new Map();
  for (const raw of body.split(/\n{2,}|(?<=[.!?])\s+/)) {
    const line = raw.replace(/\s+/g, " ").trim();
    if (!line || !ORDERING.test(line)) continue;
    for (const m of line.matchAll(/\b([A-Z]\d{3,})\b/g)) {
      const id = m[1].toUpperCase();
      if (id === ticket.id.toUpperCase() || declared.has(id)) continue;
      if (!found.has(id)) found.set(id, line.length > 140 ? line.slice(0, 137) + "..." : line);
    }
  }
  if (!found.size) return null;
  const ids = [...found.keys()];
  return {
    item: ticket.id,
    names: ids,
    quotes: [...found.values()],
    message:
      `${ticket.id} has \`blocked-by: []\` and a body that reads like an order: "${found.get(ids[0])}". ` +
      `Prose blocks nobody. If ${ids.join(" and ")} really must land first, say so where it is read: ` +
      `${FACTORY} ticket block ${ticket.id} ${ids.join(" ")}. If it must not, reword the line and build this now.`,
  };
}

// Status is the folder, so the same id living in two folders is two contradictory
// answers to "where is this ticket". Files written by hand rather than through the
// CLI are how it happens. Nothing downstream can be trusted until it is resolved.
function duplicateIds(tickets) {
  const seen = new Map();
  for (const t of tickets) {
    const key = t.id.toUpperCase();
    seen.set(key, [...(seen.get(key) || []), t.path]);
  }
  return [...seen.entries()].filter(([, paths]) => paths.length > 1);
}

function refuseIfAmbiguous(tickets, only) {
  const dupes = duplicateIds(tickets).filter(([id]) => !only || id === only.toUpperCase());
  if (!dupes.length) return;
  const detail = dupes.map(([id, paths]) => `${id} is in ${paths.join(" and ")}`).join("; ");
  // Two copies in the same folder is not a wrong-folder mistake - neither copy is the
  // wrong one, so the fix is a fresh id for one of them, not a deletion.
  const sameFolder = dupes.find(([, paths]) => new Set(paths.map((p) => path.dirname(p))).size < paths.length);
  fail("duplicate-id", `the board is ambiguous: ${detail}`, {
    command: sameFolder
      // The CLI cannot tell the copy from the original, so it names both (audit CLI-L17).
      ? `give the copy - ${sameFolder[1].join(" or ")} - the free id ${allocateId(tickets, sameFolder[0][0])}: change its id: line and its file name`
      : "delete the copy in the wrong folder, then retry",
  });
}

function findTicket(root, id) {
  const tickets = readTickets(root);
  refuseIfAmbiguous(tickets, String(id));
  const wanted = String(id).toUpperCase();
  return tickets.find((t) => t.id.toUpperCase() === wanted) || null;
}

function slugify(title) {
  return (
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 50) || "untitled"
  );
}

function archivedTicketIds(root) {
  const dir = path.join(root, HOME, "milestones");
  if (!fs.existsSync(dir)) return [];
  const ids = [];
  for (const file of fs.readdirSync(dir).sort()) {
    if (!/-archive\.md$/i.test(file)) continue;
    try {
      const text = fs.readFileSync(path.join(dir, file), "utf8");
      for (const m of text.matchAll(/^- \*\*([FBC]\d{3,})\*\*/gm)) ids.push(m[1].toUpperCase());
    } catch {}
  }
  return ids;
}

function allocateId(tickets, letter, extraIds = []) {
  let max = 0;
  for (const id of [...tickets.map((t) => t.id), ...extraIds]) {
    const m = String(id).match(/^([A-Z])(\d+)$/i);
    if (m && m[1].toUpperCase() === letter) max = Math.max(max, Number(m[2]));
  }
  return letter + String(max + 1).padStart(3, "0");
}

// Writers serialize through one coarse lock, so two sessions cannot allocate the same id
// or cross each other mid-move. mkdir is the atomic primitive. Readers never take it - a
// reader's answer to a race is to skip the vanished file, not to wait. A lock left by a
// crashed process goes stale after 10 seconds and is taken over.
const LOCK_STALE_MS = 10_000;

function withBoardLock(root, fn) {
  // In the shared folder, so a claim in one worktree and a claim in another are made one at a time.
  return withDirLock(path.join(sharedDir(root), "board.lock"), fn);
}

// The lock folders this process holds now. A second take of one of them in the same process runs
// its function at once: a command that holds the board lock and calls a part that takes it again
// never waits on itself.
const LOCKS_HELD = new Set();

/** Run fn while this process holds the lock folder `lock`. mkdir is atomic, so one process
 *  at a time holds it. A lock older than LOCK_STALE_MS belongs to a dead process. The lock is
 *  re-entrant within one process. */
function withDirLock(lock, fn) {
  const key = path.resolve(lock);
  if (LOCKS_HELD.has(key)) return fn();
  fs.mkdirSync(path.dirname(lock), { recursive: true });
  // The lock names its holder, so a lock that a killed process left is taken over at once, and
  // a holder releases only its own lock (audit CLI-M5).
  const owner = path.join(lock, "owner");
  const me = `${process.pid} ${crypto.randomUUID()}`;
  for (;;) {
    try {
      fs.mkdirSync(lock);
      fs.writeFileSync(owner, me);
      break;
    } catch (e) {
      if (e.code !== "EEXIST") throw e;
      let text = "";
      try {
        text = fs.readFileSync(owner, "utf8");
      } catch {}
      let stale = false;
      try {
        stale = text ? !pidAlive(Number(text.split(" ")[0])) : Date.now() - fs.statSync(lock).mtimeMs > LOCK_STALE_MS;
      } catch {}
      // One waiter at a time frees a stale lock, and only while it still names the dead holder.
      const breaker = `${lock}.break`;
      if (stale) {
        try {
          fs.writeFileSync(breaker, String(process.pid), { flag: "wx" });
          try {
            let now = "";
            try {
              now = fs.readFileSync(owner, "utf8");
            } catch {}
            if (now === text) fs.rmSync(lock, { recursive: true, force: true });
          } finally {
            fs.rmSync(breaker, { force: true });
          }
          continue;
        } catch {
          try {
            if (!pidAlive(Number(fs.readFileSync(breaker, "utf8"))) || Date.now() - fs.statSync(breaker).mtimeMs > LOCK_STALE_MS) fs.rmSync(breaker, { force: true });
          } catch {}
        }
      }
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 25);
    }
  }
  // fail() exits without unwinding, so the exit handler is what guarantees release. It runs
  // after the finally below, which has already let the next process in - so the owner check
  // keeps it from deleting *their* lock.
  let held = true;
  LOCKS_HELD.add(key);
  const release = () => {
    if (!held) return;
    held = false;
    LOCKS_HELD.delete(key);
    try {
      if (fs.readFileSync(owner, "utf8") === me) fs.rmSync(lock, { recursive: true, force: true });
    } catch {}
  };
  process.once("exit", release);
  try {
    return fn();
  } finally {
    release();
  }
}

// A limited number of heavy checks at a time on one machine (F067, F073): parallel sessions
// that each start a full build make the Mac too hot and slow for all of them. `heavy: N` in
// .factory/config sets the number, 1 by default, and FACTORY_HEAVY overrides it on one machine,
// because the config file is tracked and goes to every machine. Each of the N places is one
// fixed lock file for the user, so every project and every session shares them. They are not
// in os.tmpdir(): that follows TMPDIR, and an agent sandbox can set its own (B058). Windows has
// no /tmp; its temp folder is per user already. FACTORY_HEAVY_LOCK_FILE names another file for
// place 1, so a test gets locks of its own.
function heavyLockPath(place = 1) {
  const base = process.env.FACTORY_HEAVY_LOCK_FILE
    ? path.resolve(process.env.FACTORY_HEAVY_LOCK_FILE)
    : process.platform === "win32"
      ? path.join(os.tmpdir(), "factory-heavy.lock")
      : `/tmp/factory-heavy-${process.getuid()}.lock`;
  return place === 1 ? base : base.replace(/(\.lock)?$/, `-${place}$1`);
}

/** How many heavy checks may run at one time on this machine: FACTORY_HEAVY, else `heavy:` in
 *  .factory/config, else 1. */
function heavyLimit(root) {
  const raw = process.env.FACTORY_HEAVY ?? readConfig(root).heavy;
  if (raw === undefined || raw === "") return 1;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1) fail("bad-config", `heavy must be a whole number of 1 or more, not ${JSON.stringify(raw)}`, { command: "factory help verify" });
  return n;
}

// Each lock names the pid of its holder, because a heavy check can run for an hour and an age
// says nothing about a dead holder. Returns the milliseconds this process waited; the lock goes
// when the process exits.
function takeHeavyLock(root, what) {
  const limit = heavyLimit(root);
  const places = Array.from({ length: limit }, (_, k) => heavyLockPath(k + 1));
  // A heavy check that a heavy check started (the test suite runs target run and verify run
  // --heavy) already holds a lock through its parent. Waiting for it would never end.
  const inherited = process.env.FACTORY_HEAVY_LOCK;
  if (inherited) {
    for (let k = 1; k <= Math.max(limit, 8); k++) {
      try {
        if (JSON.parse(fs.readFileSync(heavyLockPath(k), "utf8")).nonce === inherited) return 0;
      } catch {}
    }
  }
  const nonce = crypto.randomUUID();
  const mine = JSON.stringify({ pid: process.pid, nonce, root, command: what, since: new Date().toISOString() });
  const began = Date.now();
  let told = false;
  let lock = null;
  while (!lock) {
    let holder = null;
    for (const place of places) {
      const got = tryHeavyLock(place, mine);
      if (got === true) {
        lock = place;
        break;
      }
      holder = holder || got;
    }
    if (lock) break;
    if (!told && !JSON_MODE) {
      const what = limit === 1 ? "one heavy check at a time" : `${limit} heavy checks at a time`;
      process.stderr.write(`waiting for the heavy lock${holder ? ` held by pid ${holder.pid}${holder.command ? ` (${holder.command})` : ""}` : ""}: ${what} on this machine\n`);
      told = true;
    }
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100);
  }
  // The checks this process starts inherit the environment, so a nested heavy check sees
  // that its parent holds the lock.
  process.env.FACTORY_HEAVY_LOCK = nonce;
  // Release only a lock this process still owns (D036): a lock somebody freed and took over
  // is theirs.
  process.once("exit", () => {
    try {
      if (fs.readFileSync(lock, "utf8") === mine) fs.rmSync(lock, { force: true });
    } catch {}
  });
  return Date.now() - began;
}

/** Take one lock file: true when this process holds it now, else its live holder or null. A
 *  dead holder's lock is freed and taken in the same call. */
function tryHeavyLock(lock, mine) {
  for (;;) {
    try {
      fs.writeFileSync(lock, mine, { flag: "wx" });
      return true;
    } catch (e) {
      // A sandbox that denies the write would make every heavy check run unguarded.
      if (["EACCES", "EPERM", "EROFS", "ENOENT"].includes(e.code)) {
        fail("heavy-lock", `cannot write the heavy lock ${lock} (${e.code}). Allow this process to write it, then run again.`, { command: "factory help verify" });
      }
      if (e.code !== "EEXIST") throw e;
    }
    let text = "";
    let holder = null;
    let age = 0;
    try {
      age = Date.now() - fs.statSync(lock).mtimeMs;
      text = fs.readFileSync(lock, "utf8");
      holder = JSON.parse(text);
    } catch {}
    // A lock with no readable pid is a holder that died between create and write, once it is
    // older than a write can take.
    // A holder that leads a process group dies before its check when it is killed, so a live
    // process of its group still holds the lock (B070, audit CLI-H2).
    const dead = holder && Number.isInteger(holder.pid) ? !pidAlive(holder.pid) && !groupAlive(holder.pid) : age > LOCK_STALE_MS;
    if (!dead) return holder;
    // One waiter at a time frees a dead lock, under a breaker file that names its pid. It reads
    // the lock again and removes it only while it still holds the dead text, so a lock that a
    // live waiter took in between is never removed (B070, audit CLI-H1). The old rename and
    // link back left the lock path empty, and two waiters could both take it.
    const breaker = `${lock}.break`;
    try {
      fs.writeFileSync(breaker, String(process.pid), { flag: "wx" });
    } catch {
      try {
        const pid = Number(fs.readFileSync(breaker, "utf8"));
        if (!pidAlive(pid) || Date.now() - fs.statSync(breaker).mtimeMs > LOCK_STALE_MS) fs.rmSync(breaker, { force: true });
      } catch {}
      return holder;
    }
    try {
      if (fs.readFileSync(lock, "utf8") === text) fs.rmSync(lock, { force: true });
    } catch {}
    fs.rmSync(breaker, { force: true });
  }
}

function groupAlive(pid) {
  if (process.platform === "win32" || pid <= 1) return false;
  try {
    process.kill(-pid, 0);
    return true;
  } catch (e) {
    return e.code === "EPERM";
  }
}

function pidAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e.code === "EPERM";
  }
}

// What the last `next` handed out, plus the board counts at that moment. `next` keeps it
// to spot a stall; `ticket new` compares against it to spot a board that only grows.
function readLastNext(root) {
  try {
    return JSON.parse(fs.readFileSync(path.join(root, HOME, "state", "last-next"), "utf8"));
  } catch {
    return null;
  }
}

// Kept exact so a milestone nobody has written yet can be told apart from one that was.
const MILESTONE_GOAL_PLACEHOLDER = "One sentence on what shipping this gets us.";

// The command or the url that runs the milestone end to end. The scaffold has the line empty,
// and `next` asks for the smallest slice until a ticket is done or the line has a value.
const RUNS_LINE = "Runs end to end:";
// null means the file has no such line: a milestone from before the line existed.
function milestoneRuns(body) {
  const m = body.match(/^Runs end to end:[ \t]*(.*)$/m);
  if (!m) return null;
  const value = m[1].trim();
  return /^<.*>$/.test(value) ? "" : value;
}

// "" means the milestone has no goal: either empty or still the scaffold's line.
function milestoneGoal(body) {
  const m = body.match(/^## Goal\s*\n([\s\S]*?)(?=\n## |$)/m);
  const text = m ? m[1].trim() : "";
  return text === MILESTONE_GOAL_PLACEHOLDER ? "" : text;
}

function readMilestones(root) {
  const dir = path.join(root, HOME, "milestones");
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const file of fs.readdirSync(dir).sort()) {
    if (!file.endsWith(".md") || /-archive\.md$/i.test(file)) continue;
    let text;
    try {
      text = fs.readFileSync(path.join(dir, file), "utf8");
    } catch (e) {
      if (e.code === "ENOENT") continue;
      throw e;
    }
    const { data, body } = parseFrontmatter(text);
    out.push({
      id: data.id || file.split("-")[0],
      title: data.title || "",
      path: path.join(HOME, "milestones", file),
      goal: milestoneGoal(body),
      runs: milestoneRuns(body),
      // The tickets this milestone will not ship without. Empty means every ticket in it
      // counts, which is what a milestone meant before this field existed.
      requires: asList(data.requires).map((r) => String(r).toUpperCase()),
      // F136: the time budget of the scope, and when its first ticket started.
      budget: String(data.budget || "").trim(),
      started: String(data.started || "").trim(),
      // F135: the version that made the milestone. The milestone check holds only such a milestone.
      made: String(data.made || "").trim(),
      body,
    });
  }
  return out;
}

// Unfinished work is resumed before new work is started. The parked statuses are ranked
// out of reach as a second line of defence; `next` never puts one in this sort at all.
const STATUS_RANK = { "in-progress": 0, "in-review": 1, todo: 2, blocked: 98, cancelled: 99, done: 99 };

// ─────────────────────────────────────────── milestone standing

/** What has to be true for a milestone to be complete.
 *
 *  "every ticket in done/" stopped working the moment a ticket could be cancelled or handed
 *  to a person: neither will ever reach done/, so the milestone could never close and the
 *  signal that says "this is the natural place to verify" would never fire again.
 *
 *  So a milestone names its required outcomes. With `requires:` set, those tickets and only
 *  those decide - everything else in the milestone is welcome and not load-bearing. Without
 *  it, every ticket in the milestone decides, less the ones nothing here can move: cancelled
 *  work, and work a person owns. */
function milestoneStanding(milestone, tickets) {
  const own = tickets.filter((t) => (t.milestone || "").toUpperCase() === milestone.id.toUpperCase());
  const named = milestone.requires.length;
  // Nothing on this board can move a cancelled ticket or a person's, so neither decides -
  // on either path. Naming one in `requires:` must not put back the trap `requires:` exists
  // to remove.
  const movable = (t) => t.status !== "cancelled" && t.owner === AGENT_OWNER;
  const chosen = named ? own.filter((t) => milestone.requires.includes(t.id.toUpperCase())) : own;
  const required = chosen.filter(movable);
  const outstanding = required.filter((t) => t.status !== "done");
  const excused = own
    .filter((t) => !required.some((r) => r.id === t.id))
    .map((t) => ({ item: t.id, status: t.status, owner: t.owner }));
  const missing = milestone.requires.filter((r) => !own.some((t) => t.id.toUpperCase() === r));
  return {
    total: own.length,
    done: own.filter((t) => t.status === "done").length,
    declared: named > 0,
    required: required.map((t) => t.id),
    outstanding: outstanding.map((t) => ({ item: t.id, status: t.status, owner: t.owner })),
    excused,
    // Would have decided, and cannot: cancelled work, and work a person owns. Completion is
    // reported off what was left, so it must never be told as "everything is in done/".
    stranded: chosen.filter((t) => !movable(t)).map((t) => ({ item: t.id, status: t.status, owner: t.owner })),
    // Named in `requires:` and not on the board at all: a hand-edit, or a ticket deleted
    // instead of cancelled. A milestone cannot be complete while it requires a ghost.
    missing,
    // The half of `missing` that is on the board, just in another milestone. `milestone
    // requires` refuses those; a hand-edited `requires:` can still name one.
    elsewhere: missing
      .map((r) => tickets.find((t) => t.id.toUpperCase() === r))
      .filter(Boolean)
      .map((t) => ({ item: t.id, milestone: t.milestone || "" })),
    complete: required.length > 0 && outstanding.length === 0 && missing.length === 0,
  };
}

/** Said when a ticket a milestone names in `requires:` stops being able to reach done/.
 *  The milestone still completes - it is excused - but which outcome just fell out of the
 *  shipping decision is only obvious at the moment it falls, so it is said there. */
function excusedFromMilestones(root, ticket, why) {
  const wanted = ticket.id.toUpperCase();
  const ids = readMilestones(root)
    .filter((m) => m.requires.includes(wanted))
    .map((m) => m.id);
  if (!ids.length) return null;
  const one = ids.length === 1;
  return {
    milestones: ids,
    message:
      `${ids.join(", ")} ${one ? "requires" : "require"} ${ticket.id}, and ${why} never blocks a milestone, so ` +
      `${one ? "it completes" : "they complete"} without that outcome. If it still has to ship, say what carries it: ` +
      `${FACTORY} milestone requires ${one ? ids[0] : "<milestone>"} <ids>.`,
  };
}

// ─────────────────────────────────────────── shape warnings

// Shapes that make a board hard to build. The CLI already holds every ticket, so the two
// moments work is written down and handed out are the moments to say what looks wrong with
// its shape. Warnings only, always: this harness does not gate, and a shape that looks
// wrong from here is sometimes exactly right, which only the person can know.
const FAN_OUT_MAX = 3; // tickets one ticket can block before it is a hub
const CHECKS_MAX = 7; // acceptance checks on one ticket
const CHAIN_MIN = 4; // shorter than this is an ordering, not a chain

/** The acceptance checks on a ticket - the boxes under "## Done when". */
function doneWhenChecks(root, ticket) {
  let text;
  try {
    text = fs.readFileSync(path.join(root, ticket.path), "utf8");
  } catch {
    return 0;
  }
  const at = sectionRange(text, "Done when");
  if (!at) return 0;
  return (text.slice(at.start, at.end).match(/^\s*- \[[ xX]\]/gm) || []).length;
}

/** The "Done when" lines of a ticket that name an environment: a url, live, staging,
 *  production or dev. Such a line is about something a user sees in a place. */
const ENVIRONMENT_WORDS = /https?:\/\/|\b(?:live|staging|production|prod|dev)\b/i;
function environmentLines(root, ticket) {
  const text = fs.readFileSync(path.join(root, ticket.path), "utf8");
  const at = sectionRange(text, "Done when");
  if (!at) return [];
  return text
    .slice(at.start, at.end)
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => /^- \[[ xX]\]/.test(l) && ENVIRONMENT_WORDS.test(l))
    .map((l) => l.replace(/^- \[[ xX]\]\s*/, ""));
}

/** The longest run of tickets that must happen one after another. Cycles are hand-written
 *  mistakes rather than chains, so a revisit ends that path instead of recursing forever. */
function longestChain(tickets) {
  const byId = new Map(tickets.map((t) => [t.id.toUpperCase(), t]));
  const memo = new Map();
  const onPath = new Set();
  const walk = (id) => {
    if (memo.has(id)) return memo.get(id);
    if (onPath.has(id)) return [];
    onPath.add(id);
    let best = [];
    for (const b of byId.get(id).blockedBy.map((x) => x.toUpperCase())) {
      if (!byId.has(b)) continue;
      const run = walk(b);
      if (run.length > best.length) best = run;
    }
    onPath.delete(id);
    const chain = [...best, id];
    memo.set(id, chain);
    return chain;
  };
  let longest = [];
  for (const id of byId.keys()) {
    const chain = walk(id);
    if (chain.length > longest.length) longest = chain;
  }
  return longest;
}

/** Rings in blocked-by: a ticket ordered behind itself, however long the way round. Nothing
 *  on a ring can ever reach done/, and no single ticket shows it - `ticket show` on any of
 *  them looks like an ordinary wait - so the ring has to be named where the board is read
 *  whole. Each ring is returned in waiting order: the first waits on the second, and the
 *  last waits on the first. */
function blockedCycles(tickets) {
  const byId = new Map(tickets.map((t) => [t.id.toUpperCase(), t]));
  const settled = new Set();
  const at = new Map(); // id -> where it sits on the path being walked now
  const path = [];
  const rings = [];
  const seen = new Set();
  const walk = (id) => {
    if (settled.has(id)) return;
    if (at.has(id)) {
      const ring = path.slice(at.get(id));
      const key = [...ring].sort().join(",");
      if (!seen.has(key)) {
        seen.add(key);
        rings.push(ring);
      }
      return;
    }
    at.set(id, path.length);
    path.push(id);
    for (const b of byId.get(id).blockedBy.map((x) => x.toUpperCase())) if (byId.has(b)) walk(b);
    path.pop();
    at.delete(id);
    settled.add(id);
  };
  for (const id of byId.keys()) walk(id);
  return rings;
}

/** Warn about the shape of the work in front of the agent right now: the tickets named in
 *  `ids`, and the milestone they sit in. Everything is derived from the board - nothing is
 *  stored, so a warning stops the moment the shape changes. */
function shapeWarnings(root, tickets, ids = [], milestoneId = null) {
  const live = tickets.filter((t) => t.status !== "done" && t.status !== "cancelled");
  const wanted = new Set(ids.filter(Boolean).map((i) => String(i).toUpperCase()));
  const warnings = [];

  const blocks = new Map();
  for (const t of live)
    for (const b of t.blockedBy) {
      const key = b.toUpperCase();
      blocks.set(key, [...(blocks.get(key) || []), t.id]);
    }

  for (const id of wanted) {
    const ticket = tickets.find((t) => t.id.toUpperCase() === id);
    if (!ticket) continue;
    const waiting = blocks.get(id) || [];
    if (waiting.length > FAN_OUT_MAX) {
      warnings.push({
        kind: "hub",
        item: ticket.id,
        blocks: waiting,
        message:
          `${ticket.id} blocks ${waiting.length} other tickets (${waiting.join(", ")}). One ticket late ` +
          `means ${waiting.length} stalled - if they only need part of it, split that part out and let the rest wait.`,
      });
    }
    const checks = doneWhenChecks(root, ticket);
    if (checks > CHECKS_MAX) {
      warnings.push({
        kind: "checks",
        item: ticket.id,
        checks,
        message:
          `${ticket.id} carries ${checks} acceptance checks. Past about ${CHECKS_MAX} a ticket is usually two ` +
          `tickets, and a session that gets eight of them true still cannot move it.`,
      });
    }
  }

  if (milestoneId) {
    const own = live.filter((t) => (t.milestone || "").toUpperCase() === String(milestoneId).toUpperCase());
    const chain = longestChain(own);
    if (chain.length >= CHAIN_MIN && chain.length >= Math.ceil(own.length * 0.75)) {
      warnings.push({
        kind: "chain",
        milestone: String(milestoneId).toUpperCase(),
        chain,
        message:
          `${String(milestoneId).toUpperCase()} is one long serial chain: ${chain.join(" -> ")}. ` +
          `Nothing in it can be built beside anything else, so one slow ticket holds the whole milestone.`,
      });
    }
  }

  return warnings;
}

function warningLines(warnings) {
  if (!warnings.length) return "";
  return "\n\n" + warnings.map((w) => `  warning: ${w.message}`).join("\n");
}

