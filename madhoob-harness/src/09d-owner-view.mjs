// ─────────────────────────────────────────── a ticket that an owner can read cold (F132)

// The guide text that `ticket new` writes. A ticket that still holds one of these lines at the
// move to in-review or done was never written for a person: the move refuses it.
const GOAL_GUIDE = "One sentence on what has to become true.";
const FOR_WHOM_GUIDE = "One or two sentences: who uses the result, and why it matters to them.";
const HOW_TO_TRY_GUIDE = "A link or a screen name, then numbered steps that a person can follow in 2 minutes.";
const DONE_WHEN_GUIDE = ["Something you can observe being true or false", "Another one"];
// What to write in place of each guide line.
const GUIDE_FIX = new Map([
  [GOAL_GUIDE, 'under "## Goal": what has to become true, in one sentence'],
  [FOR_WHOM_GUIDE, 'under "## For whom and why": who uses the result, and why it matters to them'],
  [HOW_TO_TRY_GUIDE, 'under "## How to try it": a link or a screen name, then numbered steps'],
  ...DONE_WHEN_GUIDE.map((line) => [line, 'under "## Done when": a line that a person can check as true or false']),
]);

// F133: the proof that the user can ask for, and the line of a ticket with no screen.
const PROOF_KINDS = ["screenshot", "video"];
const PROOF_IMAGE = /\.(png|jpe?g|gif|webp|svg|avif)$/i;
const PROOF_VIDEO = /\.(mp4|webm|mov|m4v|mkv)$/i;
const NO_SCREEN = /^No screen:[ \t]*\S/m;

/** The body that `ticket new` writes, with the guide text in each part. */
function newTicketBody(typeKey) {
  return `

## Goal

${GOAL_GUIDE}

## For whom and why

${FOR_WHOM_GUIDE}

## How to try it

${HOW_TO_TRY_GUIDE}

## Done when

- [ ] ${DONE_WHEN_GUIDE[0]}
- [ ] ${DONE_WHEN_GUIDE[1]}

## Steps

${STEPS[typeKey].map((s) => `- [ ] ${s}`).join("\n")}
`;
}

/** The text of a ticket, with LF line ends. */
function ticketText(root, ticket) {
  return fs.readFileSync(path.join(root, ticket.path), "utf8").replace(/\r\n?/g, "\n");
}

/** The text of one `## ` part with no heading and no guide line, or null when the part is missing. */
function partText(text, heading) {
  const at = sectionRange(text, heading);
  if (!at) return null;
  return text
    .slice(at.start, at.end)
    .split("\n")
    .slice(1)
    .filter((l) => !GUIDE_FIX.has(l.trim()))
    .join("\n")
    .trim();
}

/** Why an owner cannot read this ticket cold: guide text, an empty "How to try it", and proof
 *  files that are not on the disk. Each item says what to write. */
function unclearParts(root, ticket) {
  const text = ticketText(root, ticket);
  const body = parseFrontmatter(text).body;
  const found = [];
  const seen = new Set();
  for (const raw of body.split("\n")) {
    const line = raw.trim().replace(/^- \[[ xX]\]\s*/, "");
    if (GUIDE_FIX.has(line) && !seen.has(line)) {
      seen.add(line);
      const part = GUIDE_FIX.get(line).match(/"## ([^"]+)"/)[1];
      found.push({ what: `guide text in ${part}`, message: `the guide text "${line}" is still in the ticket. Write ${GUIDE_FIX.get(line)}.` });
    }
  }
  if (!seen.has(HOW_TO_TRY_GUIDE) && !partText(body, "How to try it")) {
    found.push({ what: "an empty How to try it", message: `"How to try it" is empty. Write a part "## How to try it": a link or a screen name, then numbered steps.` });
  }
  for (const e of readEvidence(root, ticket)) {
    if (!fs.existsSync(path.join(root, e.path))) found.push({ what: `the lost proof file ${e.path}`, message: `the proof file ${e.path} is not on the disk. Put the file there, or remove its line from "## Evidence".` });
  }
  return found;
}

/** What is missing, said once for each kind: "guide text in Goal, Done when; an empty How to try it". */
function missingWords(unclear) {
  const guide = [...new Set(unclear.filter((u) => u.what.startsWith("guide text in ")).map((u) => u.what.slice("guide text in ".length)))];
  return [...(guide.length ? [`guide text in ${guide.join(", ")}`] : []), ...unclear.filter((u) => !u.what.startsWith("guide text in ")).map((u) => u.what)].join("; ");
}

/** A move that the ticket check would refuse, while the check is off: one line in the changes
 *  log, so the user reads it in the report. The caller holds the board lock. */
function recordCheckOff(root, ticket, missing) {
  const data = readChanges(root);
  const behavior = redact(root, `the ticket check was off: ${ticket.title || ticket.id} moved with ${missing}`);
  data.entries = [{ id: `${ticket.id}-check-off`, kind: "check-off", title: ticket.title, behavior, where: "not live yet", status: "built", date: today(), at: new Date().toISOString(), reported: false, session: "" }, ...data.entries];
  writeChanges(root, data);
  return behavior;
}

/** The moves with the ticket check off since the last report. */
const checksOffCount = (root) => readChanges(root).entries.filter((e) => e && e.kind === "check-off" && e.reported === false).length;

/** The image and video files that prove a ticket: its evidence, and the artifacts that carry its id. */
function proofFiles(root, ticket) {
  const listed = readEvidence(root, ticket);
  const named = artifactsNaming(root, ticket.id).filter((rel) => !listed.some((e) => e.path === rel)).map((rel) => ({ path: rel, note: "" }));
  return [...listed, ...named].map((e) => ({
    path: e.path,
    kind: PROOF_IMAGE.test(e.path) ? "image" : PROOF_VIDEO.test(e.path) ? "video" : "other",
    exists: fs.existsSync(path.join(root, e.path)),
    shows: e.note || "",
  }));
}

/** F133: why a ticket with a proof request cannot move to done yet, or "". */
function proofMissing(root, ticket) {
  if (!ticket.proof || NO_SCREEN.test(ticketText(root, ticket))) return "";
  const kind = ticket.proof === "video" ? "video" : "image";
  if (proofFiles(root, ticket).some((f) => f.exists && f.kind === kind)) return "";
  return `the user asked for a ${ticket.proof} of this ticket, and no ${kind} file of it is on the disk. ` +
    `Record one with the steps of "How to try it" (the browser-qa skill), then ${FACTORY} ticket evidence ${ticket.id} <path> "<what it shows, and on which environment>". ` +
    `A ticket with no screen says so in one line of the ticket: "No screen: <why>".`;
}

/** The check at the move to in-review or done. A ticket made from this version is refused; an
 *  older ticket gets warnings only. Returns the warnings, or exits with the refusal.
 *  FACTORY_TICKET_CHECK=off is for the fixtures of the test suite, which move tickets that still
 *  hold the guide text. It is no quiet way past the check: a move that the check would refuse
 *  prints a warning, and the changes log records it for the report. */
function ownerCheck(root, ticket, status) {
  if (!["in-review", "done"].includes(status) || ticket.status === status) return [];
  const off = process.env.FACTORY_TICKET_CHECK === "off";
  const unclear = unclearParts(root, ticket);
  const proof = status === "done" ? proofMissing(root, ticket) : "";
  if (off && ticket.made && unclear.length) {
    if (proof) fail("ticket-unclear", `${ticket.id} cannot move to ${status}: ${proof} Then run the move again.`, { command: `${FACTORY} show ${ticket.id} --short` });
    return [`${recordCheckOff(root, ticket, missingWords(unclear))}. The user reads this line in the report.`];
  }
  const refused = [...(ticket.made ? unclear.map((u) => u.message) : []), ...(proof ? [proof] : [])];
  if (refused.length) {
    fail("ticket-unclear", `${ticket.id} cannot move to ${status}: ${refused.join(" ")} Then run the move again.`, { command: `${FACTORY} show ${ticket.id} --short` });
  }
  return ticket.made || off ? [] : unclear.map((u) => `${ticket.id} is an old ticket, so it moves. ${u.message}`);
}

// A title in product words says what a person can do. A file name, a code or an id says nothing
// to the owner. Warned at ticket new, never refused.
const TITLE_SHAPES = [
  ["an id", /^\s*[A-Z]{1,6}-?\d+\b/],
  ["a file name", /(^|[\s(])[\w.-]*\/[\w./-]*|(^|[\s(])[\w-]+\.(md|mjs|cjs|js|jsx|ts|tsx|json|py|go|rs|rb|java|css|scss|html|ya?ml|sh|toml|txt|sql)\b/i],
  ["code", /`|\b[a-z]+_[a-z0-9_]+\b|\b[a-z]+[A-Z][A-Za-z0-9]*\b|\w\(\)|(^|\s)--?[a-z]/],
];

function titleWarning(title) {
  const hit = TITLE_SHAPES.find(([, re]) => re.test(title));
  return hit
    ? `the title reads like ${hit[0]}: "${title}". The owner reads it cold. Write what a person can do, in product words, for example "A user can reset the password".`
    : "";
}

/** The short form of a ticket: what an owner reads. `show <id> --short` and the app use it. */
function shortTicket(root, ticket) {
  const body = parseFrontmatter(ticketText(root, ticket)).body;
  const at = sectionRange(body, "Done when");
  const doneWhen = at
    ? body.slice(at.start, at.end).split("\n").flatMap((l) => {
        const m = l.trim().match(/^- \[([ xX])\]\s*(.*)$/);
        return m && !GUIDE_FIX.has(m[2].trim()) ? [{ text: m[2].trim(), checked: m[1] !== " " }] : [];
      })
    : [];
  return {
    id: ticket.id,
    title: ticket.title,
    status: ticket.status,
    forWhom: partText(body, "For whom and why") || "",
    howToTry: partText(body, "How to try it") || "",
    doneWhen,
    proof: { want: ticket.proof || "", files: proofFiles(root, ticket) },
    waitingOn: ticket.waitingOn || "",
    parked: ticket.parked || null,
  };
}

function shortTicketText(s) {
  const indent = (t) => t.split("\n").map((l) => (l ? `  ${l}` : "")).join("\n");
  const files = s.proof.files.map((f) => `  ${f.path} (${f.kind}, ${f.exists ? "on the disk" : "not on the disk"})${f.shows ? ` - ${f.shows}` : ""}`);
  return [
    `${s.id}  ${s.title}  (${s.status})`,
    `For whom and why: ${s.forWhom || "not written"}`,
    "How to try it:",
    s.howToTry ? indent(s.howToTry) : "  not written",
    "Done when:",
    ...(s.doneWhen.length ? s.doneWhen.map((d) => `  [${d.checked ? "x" : " "}] ${d.text}`) : ["  not written"]),
    `Proof: ${s.proof.want ? `the user wants a ${s.proof.want}` : "no request"}${files.length ? "" : ", no file"}`,
    ...files,
    ...(s.waitingOn ? [`Waits on the user: ${s.waitingOn}`] : []),
    ...(s.parked ? [`Parked since ${s.parked.slice(0, 10)}`] : []),
  ].join("\n");
}

// ─────────────────────────────────────────── proof on request (F133)

function proofKind(given, usage) {
  const kind = String(given || "").toLowerCase();
  if (![...PROOF_KINDS, "none"].includes(kind)) fail("bad-args", usage, { command: "factory help ticket" });
  return kind;
}

/** factory ticket proof <id> screenshot|video|none */
function cmdTicketProof(root, positional) {
  const [id, given] = positional;
  const usage = `${FACTORY} ticket proof <id> screenshot|video|none`;
  if (!id) fail("bad-args", usage, { command: "factory help ticket" });
  const kind = proofKind(given, usage);
  withBoardLock(root, () => {
    const ticket = findTicket(root, id);
    if (!ticket) fail("no-such-ticket", `no ticket with id ${id}`);
    if (kind !== "none" || ticket.proof) setField(root, ticket, "proof", kind === "none" ? "" : kind);
    out(
      { status: "ok", command: "ticket proof", item: ticket.id, proof: kind === "none" ? "" : kind, path: ticket.path },
      kind === "none"
        ? `${ticket.id} needs no picture`
        : `${ticket.id} wants a ${kind}. The move to done needs ${kind === "video" ? "a video" : "an image"} file of it in "## Evidence", or a line "No screen: <why>" in the ticket.`,
    );
  });
}

// The goal of the user: its proof request and its mode (F136). Local state, like the goal start.
const GOAL_STATE = ["state", "goal.json"];

function readGoalState(root) {
  try {
    return JSON.parse(fs.readFileSync(path.join(root, HOME, ...GOAL_STATE), "utf8")) || {};
  } catch {
    return {};
  }
}

function writeGoalState(root, patch) {
  const next = { ...readGoalState(root), ...patch };
  for (const [k, v] of Object.entries(next)) if (!v) delete next[k];
  const file = path.join(root, HOME, ...GOAL_STATE);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(next, null, 2) + "\n");
}

/** steps or known. A project with no recorded mode works in steps. */
const goalMode = (root) => (readGoalState(root).mode === "known" ? "known" : "steps");

/** factory goal proof screenshot|video|none: each open ticket of the goal with a screen, and each
 *  ticket that ticket new writes in this goal. */
function cmdGoalProof(root, positional) {
  const kind = proofKind(positional[0], `${FACTORY} goal proof screenshot|video|none`);
  withBoardLock(root, () => {
    writeGoalState(root, { proof: kind === "none" ? "" : kind });
    const tickets = readTickets(root);
    const { milestones } = goalScope(root, sessionIdentity(), tickets);
    const open = tickets.filter((t) => OPEN_STATUSES.includes(t.status) && t.owner === AGENT_OWNER && (!milestones.size || milestones.has(t.milestone)));
    const set = [];
    const noScreen = [];
    for (const t of open) {
      if (NO_SCREEN.test(ticketText(root, t))) {
        noScreen.push(t.id);
        continue;
      }
      if (kind === "none" && !t.proof) continue;
      setField(root, t, "proof", kind === "none" ? "" : kind);
      set.push(t.id);
    }
    out(
      { status: "ok", command: "goal proof", proof: kind === "none" ? "" : kind, tickets: set, noScreen },
      (kind === "none" ? `no picture for the goal${set.length ? `: cleared on ${set.join(", ")}` : ""}` : `the goal wants a ${kind} for each ticket with a screen: ${set.length ? set.join(", ") : "no open ticket yet"}`) +
        (noScreen.length ? `\n  no screen: ${noScreen.join(", ")}` : "") +
        (kind === "none" ? "" : `\n  each new ticket of this goal gets it too. A ticket with no screen says so in one line: "No screen: <why>".`),
    );
  });
}

/** factory goal mode known|steps */
function cmdGoalMode(root, positional) {
  const mode = String(positional[0] || "").toLowerCase();
  if (!["known", "steps"].includes(mode)) fail("bad-args", `${FACTORY} goal mode known|steps`, { command: "factory help goal" });
  writeGoalState(root, { mode: mode === "known" ? "known" : "" });
  out(
    { status: "ok", command: "goal mode", mode },
    mode === "known"
      ? `known mode: one plan, no stop between scopes. A normal-risk ticket needs its green checks only. The one review of each milestone comes at ${FACTORY} milestone check <id>. Give each scope a time budget: ${FACTORY} milestone budget <id> <hours>h. A question for the user and a step on a live system work as before.`
      : "steps mode: a stop for approval between scopes, and one review for each normal-risk ticket.",
  );
}

// ─────────────────────────────────────────── where are we (F134)

/** The lines `- <environment>: <url>` of "## Where to open it" in the project rules. */
function whereToOpen(root) {
  return (rulesSection(readRules(root), "Where to open it") || []).flatMap((line) => {
    const m = line.match(/^- ([^:]+?):\s*(\S.*?)\s*$/);
    return m ? [{ env: m[1].trim(), url: m[2] }] : [];
  });
}

// Each login of "## Access" can carry `check: <command>`. access check runs it and keeps the state
// here: a name and a state, never a value or an output.
const ACCESS_STATE = ["state", "access.json"];
const ACCESS_LIMIT_MS = 20_000;

function accessLogins(root) {
  return (rulesSection(readRules(root), "Access") || []).flatMap((line) => {
    const m = line.match(/^- ([^:]+?):/);
    if (!m) return [];
    const check = line.match(/\bcheck:\s*`([^`]+)`/) || line.match(/\bcheck:\s*(.+?)\s*$/);
    return [{ name: m[1].trim(), check: check ? check[1].trim() : "" }];
  });
}

function readAccessState(root) {
  try {
    return JSON.parse(fs.readFileSync(path.join(root, HOME, ...ACCESS_STATE), "utf8")) || {};
  } catch {
    return {};
  }
}

/** Each login of the access list with its last state: ok, expired or unknown. */
function accessList(root) {
  const state = readAccessState(root);
  return accessLogins(root).map((l) => ({ name: l.name, state: state[l.name]?.state || "unknown", checked: state[l.name]?.checked || null }));
}

/** factory access [list] | access check */
function cmdAccess(root, positional) {
  const sub = positional[0] || "list";
  if (!["list", "check"].includes(sub)) fail("bad-args", "access takes: check, list", { command: "factory help access" });
  if (sub === "check") {
    const state = readAccessState(root);
    const checked = new Date().toISOString();
    for (const login of accessLogins(root)) {
      if (!login.check) {
        state[login.name] = { state: "unknown", checked };
        continue;
      }
      // No output is kept or printed: a check command can print a token.
      const r = spawnSync(login.check, { cwd: root, shell: true, stdio: "ignore", timeout: ACCESS_LIMIT_MS, killSignal: "SIGKILL" });
      const known = r.status !== null && !r.error && r.status !== 126 && r.status !== 127;
      state[login.name] = { state: !known ? "unknown" : r.status === 0 ? "ok" : "expired", checked };
    }
    const file = path.join(root, HOME, ...ACCESS_STATE);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(state, null, 2) + "\n");
  }
  const list = accessList(root);
  const expired = list.filter((l) => l.state === "expired").map((l) => l.name);
  out(
    { status: "ok", command: `access ${sub}`, access: list, expired },
    (list.length ? list.map((l) => `  ${l.name.padEnd(20)} ${l.state}${l.checked ? `  (checked ${l.checked.slice(0, 16).replace("T", " ")})` : ""}`).join("\n") : `no login in "## Access" of ${PROJECT_RULES}`) +
      (expired.length ? `\n  expired: ${expired.join(", ")}. Tell the user now, before the user leaves: the work that needs it waits.` : "") +
      (sub === "list" && list.length ? `\n  ${FACTORY} access check runs the "check:" command of each login.` : ""),
  );
}

/** The 3 first lines of status and report: finished or not, where to open it, what is left. */
function whereStanding(root, tickets) {
  const open = tickets.filter((t) => OPEN_STATUSES.includes(t.status) && t.owner === AGENT_OWNER && !t.later && !t.parked);
  const waits = open.filter((t) => t.waitingOn);
  const brief = readBrief(root);
  const lines = brief ? briefCoverage(brief, tickets, root) : null;
  const linesTotal = lines ? lines.length : null;
  const linesWork = lines ? lines.filter((l) => l.done > 0 && l.done === l.tickets).length : null;
  const finished = !open.length && (linesTotal === null || linesWork === linesTotal);
  const milestones = readMilestones(root);
  const active = milestones.filter((m) => open.some((t) => (t.milestone || "").toUpperCase() === m.id.toUpperCase()));
  const last = [...milestones].sort((a, b) => Number(a.id.slice(1)) - Number(b.id.slice(1))).pop();
  const goal = (active.length ? active : last ? [last] : []).map((m) => `${m.id} ${m.title}`.trim()).join("; ");
  const noTicket = lines ? lines.filter((l) => !l.tickets).length : 0;
  const names = open.slice(0, 3).map((t) => t.title || t.id).join("; ");
  const left = finished
    ? "Nothing is left."
    : (open.length ? `${plural(open.length, "open ticket")}${waits.length ? `, ${waits.length} ${waits.length === 1 ? "waits" : "wait"} on the user` : ""}: ${names}${open.length > 3 ? `; and ${open.length - 3} more` : ""}.` : "") +
      (noTicket ? `${open.length ? " " : ""}${plural(noTicket, "line")} of the brief ${noTicket === 1 ? "has" : "have"} no ticket.` : "") ||
      `${linesTotal - linesWork} of ${linesTotal} lines of the brief do not work yet.`;
  const expired = accessList(root).filter((l) => l.state === "expired").map((l) => l.name);
  return { finished, goal, linesWork, linesTotal, open: whereToOpen(root), left, expired };
}

function whereLines(where) {
  return [
    `Finished: ${where.finished ? "yes" : "no"}${where.linesTotal !== null ? ` - ${where.linesWork} of ${where.linesTotal} lines of the brief work` : ""}${where.goal ? `. Goal: ${where.goal}` : ""}`,
    `Open it: ${where.open.length ? where.open.map((o) => `${o.env} ${o.url}`).join(", ") : `no address yet - write it under "## Where to open it" in ${PROJECT_RULES}`}`,
    `Left: ${where.left}${where.expired.length ? ` Expired login: ${where.expired.join(", ")} - renew it before you leave.` : ""}`,
  ];
}

// ─────────────────────────────────────────── Later: work that is not for now (F137)

/** factory ticket later <id> "<why>" */
function cmdTicketLater(root, positional) {
  const [id, ...rest] = positional;
  const why = oneLine(rest.join(" "), "the reason").replace(/\s+/g, " ").trim();
  if (!id || !why) fail("bad-args", `${FACTORY} ticket later <id> "<why it is not for now>"`, { command: "factory help ticket" });
  withBoardLock(root, () => {
    const ticket = findTicket(root, id);
    if (!ticket) fail("no-such-ticket", `no ticket with id ${id}`);
    if (!OPEN_STATUSES.includes(ticket.status)) fail("not-open", `${ticket.id} is in ${ticket.status}: only open work can wait for later`);
    const since = ticket.later || new Date(attentionNow()).toISOString();
    setField(root, ticket, "later", since);
    setField(root, ticket, "later-why", redact(root, why));
    out(
      { status: "ok", command: "ticket later", item: ticket.id, why: redact(root, why), since, path: ticket.path },
      `${ticket.id} is in Later: ${why}\n  next does not give it. ${FACTORY} ticket now ${ticket.id} brings it back.`,
    );
  });
}

/** factory ticket now <id> */
function cmdTicketNow(root, positional) {
  const [id] = positional;
  if (!id) fail("bad-args", `${FACTORY} ticket now <id>`, { command: "factory help ticket" });
  withBoardLock(root, () => {
    const ticket = findTicket(root, id);
    if (!ticket) fail("no-such-ticket", `no ticket with id ${id}`);
    if (!ticket.later) fail("not-later", `${ticket.id} is not in Later`, { command: `${FACTORY} status` });
    dropFields(root, ticket, (key) => key === "later" || key === "later-why");
    out({ status: "ok", command: "ticket now", item: ticket.id, path: ticket.path }, `${ticket.id} is work of now again: next can give it`);
  });
}

/** The Later list of status: the Later tickets, then the parked tickets and questions. */
function laterList(root, tickets) {
  const later = tickets
    .filter((t) => OPEN_STATUSES.includes(t.status) && t.later)
    .map((t) => ({ item: t.id, title: t.title, why: t.laterWhy, since: t.later, kind: "later", question: null, blocker: null }));
  const parked = parkedList(root).map((p) => ({
    item: p.item,
    title: p.title,
    why: p.blocker ? `${p.blocker} is not available yet` : "the user said not yet",
    since: p.since,
    kind: "parked",
    question: p.question,
    blocker: p.blocker,
  }));
  return [...later, ...parked];
}

// ─────────────────────────────────────────── the parts of status for the owner

/** The M27 data of status, and its first lines: where we are, a stalled session, moves with
 *  the ticket check off, and the mode. */
function ownerStatus(root, tickets) {
  const where = whereStanding(root, tickets);
  const stalled = stalledSessions(root, tickets);
  const checksOff = checksOffCount(root);
  const mode = goalMode(root);
  const head = [
    ...whereLines(where).map((l) => `  ${l}`),
    ...(stalled.length ? ["  stopped by an error, with work left:", ...stalled.map((s) => `    session ${s.session} (${s.host}): no sign of life for ${s.minutes} min, holds ${s.tickets.join(", ")}`)] : []),
    ...(checksOff ? [`  moves with the ticket check off since the last report: ${checksOff} - ${FACTORY} changes lists them`] : []),
    ...(mode === "known" ? ["  mode: known - one review for each milestone, at the milestone check"] : []),
  ];
  return { where, access: accessList(root), mode, later: laterList(root, tickets), stalled, checksOff, head };
}

/** The Later work and the logins, as lines of status. */
function ownerStatusTail(later, access) {
  const own = later.filter((l) => l.kind === "later");
  return [
    ...(own.length ? [`  later, not for now: ${own.length}`, ...own.map((l) => `    ${l.item.padEnd(6)} ${l.title} - ${l.why}, since ${l.since.slice(0, 10)}`)] : []),
    ...(access.length ? ["  logins:", ...access.map((a) => `    ${a.name}: ${a.state}${a.checked ? ` (checked ${a.checked.slice(0, 10)})` : ""}`)] : []),
  ];
}

// ─────────────────────────────────────────── a session that stopped by an error (F138)

// A session with work in progress and no sign of life for this long, whose last turn did not end
// through the stop check, stopped by an error: a sleep of the Mac, a network error, a crash.
const STALLED_MS = 10 * 60_000;

/** The time of the last allowed stop of a session. The stop check writes it at each allowed stop. */
function lastAllowedStop(root, session) {
  try {
    const t = Date.parse(fs.readFileSync(path.join(root, HOME, "state", `keep-going-turn-${session}`), "utf8").trim());
    return Number.isFinite(t) ? t : null;
  } catch {
    return null;
  }
}

function stalledSessions(root, tickets) {
  const held = new Map();
  for (const t of tickets) {
    if (t.status === "in-progress" && t.session) held.set(t.session, [...(held.get(t.session) || []), t.id]);
  }
  const found = [];
  for (const [session, ids] of held) {
    const age = heartbeatAge(root, session);
    if (age === null || age < STALLED_MS) continue;
    const lastLife = Date.now() - age;
    const stop = lastAllowedStop(root, session);
    // The stop check runs after the last command of the turn, so a normal stop is at or after it.
    if (stop !== null && stop >= lastLife - 2_000) continue;
    const host = ids.map((id) => readClaim(root, id)?.host).find((h) => h && h !== "unknown") || "unknown";
    found.push({ session, host, since: new Date(lastLife).toISOString(), minutes: Math.floor(age / 60_000), tickets: ids });
  }
  return found;
}
