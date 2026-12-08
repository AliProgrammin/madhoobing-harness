// ─────────────────────────────────────────── a ticket in review is work (F141)

// A ticket in review has 2 states. proof: a live proof that an agent can run - free work, and the
// stop check holds the agent. user: handed to the owner, who tries it; it holds no stop. With no
// word from the agent the move to in-review records proof: "an agent can prove it" is the safe
// reading for the time of the user. An agent that cannot prove a ticket now uses an exit that the
// owner sees: a wait on a login, a question, a blocked-by, or Later.
const REVIEW_KINDS = ["proof", "user"];

/** The review state of a ticket file: user, else proof - also for any other value and for no value. */
const reviewKind = (data) => (String(data["review-waits"] || "").trim().toLowerCase() === "user" ? "user" : "proof");

/** A ticket from before version 90 with no review value: proof work, said one time by next. */
const reviewOld = (data) => !String(data["review-waits"] || "").trim() && !String(data.made || "").trim();

/** When a ticket started to wait in review: review-since, or the time its file last changed. */
function reviewSince(root, t) {
  const at = Date.parse(t.reviewSince || "");
  if (Number.isFinite(at)) return at;
  try {
    return fs.statSync(path.join(root, t.path)).mtimeMs;
  } catch {
    return attentionNow();
  }
}

/** Record what a ticket in review waits for. The caller holds the board lock. */
function setReviewWaits(root, ticket, kind, why) {
  const since = reviewSince(root, ticket);
  setField(root, ticket, "review-waits", kind);
  setField(root, ticket, "review-why", why ? redact(root, why) : "");
  if (!ticket.reviewSince) setField(root, ticket, "review-since", new Date(since).toISOString());
}

/** The kind and reason that a move to in-review records: --waits and --why, or proof. */
function reviewAtMove(flags) {
  const kind = flags?.waits === undefined ? "proof" : String(flags.waits).toLowerCase();
  if (!REVIEW_KINDS.includes(kind)) fail("bad-args", `--waits takes one of: ${REVIEW_KINDS.join(", ")}`, { command: "factory help ticket" });
  return { kind, why: flags?.why ? oneLine(String(flags.why), "--why").replace(/\s+/g, " ").trim() : "" };
}

const words5 = (text) => String(text || "").split(/\s+/).filter((w) => /[A-Za-z]/.test(w)).length >= 5;

/** A ticket handed to the owner says what only the owner can try, in 5 words or more. */
function checkReview(ticket, kind, why) {
  if (kind === "user" && !words5(why)) {
    fail("bad-args", `say what only the owner can try, and why an agent cannot, in 5 words or more: ${FACTORY} ticket review ${ticket.id} user --why "<what only you can try, and why I cannot>"`);
  }
}

/** factory ticket review <id> proof|user [--why "<what only the owner can try>"] */
function cmdTicketReview(root, positional, flags) {
  const [id, given, ...rest] = positional;
  const usage = `${FACTORY} ticket review <id> proof|user [--why "<what only you can try, and why I cannot>"]`;
  const kind = String(given || "").toLowerCase();
  if (!id || !REVIEW_KINDS.includes(kind)) fail("bad-args", usage, { command: "factory help ticket" });
  const why = oneLine(flags.why !== undefined ? String(flags.why) : rest.join(" "), "the reason").replace(/\s+/g, " ").trim();
  withBoardLock(root, () => {
    const ticket = readTickets(root).find((t) => t.id.toUpperCase() === String(id).toUpperCase());
    if (!ticket) fail("no-such-ticket", `no ticket with id ${id}`);
    if (!OPEN_STATUSES.includes(ticket.status)) fail("not-open", `${ticket.id} is in ${ticket.status}: only open work waits in review`);
    checkReview(ticket, kind, why);
    guardHeld(root, ticket, flags);
    setReviewWaits(root, ticket, kind, why);
    const words = kind === "user"
      ? `${ticket.id} waits for the owner to try it: ${why}. It holds no stop, and the try card of the question page shows it.`
      : `${ticket.id} waits for a live proof by an agent: it is free work, and next gives it before new work.`;
    out({ status: "ok", command: "ticket review", item: ticket.id, waits: kind, why: why || null, path: ticket.path }, words);
  });
}

/** The ids that hold no ticket back: done, archived, or cancelled (a cancelled ticket never
 *  reaches done, so a ticket behind it is free). */
function settledIds(root, tickets) {
  return new Set([...tickets.filter((t) => t.status === "done" || t.status === "cancelled").map((t) => t.id.toUpperCase()), ...archivedTicketIds(root)]);
}

/** The proof tickets that an agent can work on now, for the 3 lines: their count and the age of
 *  the oldest. A ticket in Later, parked, with an open blocker, or that waits on a login or on a
 *  question is not counted. */
function proofWaitsStanding(root, tickets) {
  const settled = settledIds(root, tickets);
  const logins = accessLogins(root);
  const state = readAccessState(root);
  const proof = tickets.filter(
    (t) =>
      t.status === "in-review" && t.reviewWaits === "proof" && t.owner === AGENT_OWNER && !t.later && !t.parked && !t.waitingOn &&
      !(t.login && !loginGoneWhy(t, logins, state)) && t.blockedBy.every((b) => settled.has(b.toUpperCase())),
  );
  const oldest = proof.length ? Math.min(...proof.map((t) => reviewSince(root, t))) : null;
  return { count: proof.length, oldestDays: oldest === null ? null : Math.max(0, Math.floor((attentionNow() - oldest) / 86_400_000)) };
}

/** The tickets in review that wait for the owner's try: their count and the age of the oldest. */
function tryStanding(root, tickets) {
  const mine = tickets.filter((t) => t.status === "in-review" && t.reviewWaits === "user");
  const oldest = mine.length ? Math.min(...mine.map((t) => reviewSince(root, t))) : null;
  return { count: mine.length, oldestDays: oldest === null ? null : Math.max(0, Math.floor((attentionNow() - oldest) / 86_400_000)) };
}

// The tickets that wait for the owner's try are one group card on the question page, with no
// question of their own.
const TRY_WORKS = "It works - close them";
const TRY_ONE_BY_ONE = "I answer one by one below";

function tryCard(root, tickets) {
  const mine = tickets.filter((t) => t.status === "in-review" && t.reviewWaits === "user" && !t.parked);
  if (!mine.length) return [];
  const rows = mine.map((t) => {
    const how = partText(parseFrontmatter(ticketText(root, t)).body, "How to try it") || "";
    return { id: t.id, title: t.title || t.id, how: how.split("\n").filter(Boolean).slice(0, 3).join(" ") };
  });
  const asked = new Date(Math.min(...mine.map((t) => reviewSince(root, t)))).toISOString();
  return [{ tryCard: true, item: "T-try", ticket: null, header: "Ready for you to try", question: String(mine.length), tickets: mine.map((t) => t.id), rows, asked, session: null, needs: "look" }];
}

const tryOptions = () => [TRY_WORKS, TRY_ONE_BY_ONE, `${NOT_YET} - they stay in review`];

/** The answer to the try card: close each ticket that can close, or leave them. */
function applyTryAnswer(root, card, a) {
  const said = String((Array.isArray(a.parts) && a.parts[0]) || a.raw || "").trim();
  if (said.startsWith(TRY_WORKS)) {
    const closed = [];
    const stay = [];
    withBoardLock(root, () => {
      for (const id of card.tickets) {
        const t = findTicket(root, id);
        if (!t || t.status !== "in-review") continue;
        // A ticket that the owner check or a proof request holds stays: the move would refuse it.
        const held = (isNewItem(root, t) && process.env.FACTORY_TICKET_CHECK !== "off" && unclearParts(root, t).length) || proofMissing(root, t);
        if (held) {
          stay.push(id);
          continue;
        }
        moveTicket(root, t, "done", "", null);
        recordAnswerChange(root, { item: id, question: card.header, answer: "the owner tried it: it works, and the ticket is done", session: "" });
        closed.push(id);
      }
    });
    return { item: card.item, header: card.header, answer: `it works: ${closed.join(", ") || "none"} closed${stay.length ? `; ${stay.join(", ")} stay in review, the ticket check holds them` : ""}`, effect: "try" };
  }
  if (said.startsWith(TRY_ONE_BY_ONE) || said.startsWith(NOT_YET)) return { item: card.item, header: card.header, answer: said.startsWith(NOT_YET) ? "not yet: they stay in review" : "one by one: the notes go to the tickets and to changes", effect: "try" };
  return null;
}

/** The 4 exits of an agent that cannot prove a ticket now. Each one hides the ticket from next, is
 *  in a list that the owner sees, and holds only while it is true. */
const proofExits = (id) => [
  `wait on a login: ${FACTORY} ticket wait ${id} --login "<name in ## Access>"`,
  `ask the owner: ${FACTORY} ticket wait ${id} "<question> - default: <what you do>" --needs <reason> --yes "<what occurs on yes>" --context "<what the work is, why it matters>" --recommend "<yes or no> - <why>"`,
  `wait on another ticket: ${FACTORY} ticket block ${id} <other id>`,
  `put it in Later with a reason: ${FACTORY} ticket later ${id} "<why>"`,
];

/** The hint of next for a proof ticket. */
const proofHint = (t) =>
  `${t.id} waits for a live proof. Prove each "Done when" line on the environment that it names: run it there, keep a screenshot or a log, and record it with ${FACTORY} ticket evidence ${t.id} <path> "<what it shows, on which environment>". Then ${FACTORY} ticket move ${t.id} done. ` +
  `When you cannot prove it now, use one of 4 exits - ${proofExits(t.id).join("; ")}. Or hand it to the owner: ${FACTORY} ticket review ${t.id} user --why "<what only you can try, and why I cannot>".`;

/** A cancelled ticket never reaches done: it is no blocker. */
function refuseDeadBlockers(tickets, ids) {
  const dead = ids.filter((id) => tickets.some((t) => t.id.toUpperCase() === id && t.status === "cancelled"));
  if (dead.length) fail("cancelled-blocker", `${dead.join(", ")} ${dead.length === 1 ? "is" : "are"} cancelled and never ${dead.length === 1 ? "reaches" : "reach"} done: ${dead.length === 1 ? "it blocks" : "they block"} nothing. Block on an open ticket.`);
}

/** The ring that `id` blocked by `blockers` makes, as a path back to id, or null. */
function blockRing(tickets, id, blockers) {
  const by = new Map(tickets.map((t) => [t.id.toUpperCase(), t.blockedBy.map((b) => b.toUpperCase())]));
  by.set(id, blockers);
  const seen = new Set();
  const walk = (at, trail) => {
    if (at === id && trail.length) return [...trail, at];
    if (seen.has(at)) return null;
    seen.add(at);
    for (const next of by.get(at) || []) {
      const ring = walk(next, [...trail, at]);
      if (ring) return ring;
    }
    return null;
  };
  return walk(id, []);
}

/** The same as proofHint, one line for each exit, for the plain output of next. */
const proofLines = (t) => [
  `${t.id} waits for a live proof. Prove each "Done when" line on the environment that it names: run it there, keep a screenshot or a log, and record it with ${FACTORY} ticket evidence ${t.id} <path> "<what it shows, on which environment>". Then ${FACTORY} ticket move ${t.id} done.`,
  "When you cannot prove it now, use one of 4 exits:",
  ...proofExits(t.id).map((e) => `- ${e}`),
  `Or hand it to the owner: ${FACTORY} ticket review ${t.id} user --why "<what only you can try, and why I cannot>".`,
];

/** The old tickets in review with no field, said one time for each list of them. */
function reviewUnset(root, tickets, { mark }) {
  const ids = tickets.filter((t) => t.status === "in-review" && t.reviewOld).map((t) => t.id);
  if (!ids.length) return null;
  const file = path.join(root, HOME, "state", "review-unset-said");
  const key = ids.join(",");
  try {
    if (fs.readFileSync(file, "utf8").trim() === key) return null;
  } catch {}
  if (mark) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, key + "\n");
  }
  return { tickets: ids, hint: `${plural(ids.length, "ticket")} ${ids.length === 1 ? "is" : "are"} in review: ${ids.join(", ")}. Each is free work for you unless you hand it to the owner (${FACTORY} ticket review <id> user --why "<what only you can try>") or give it one of the 4 exits: a login wait, a question, a blocked-by, or Later.` };
}

// ─────────────────────────────────────────── a ticket waits on a login (F142)

// A login that expired is one card, not one question for each ticket. A ticket that needs it
// records `login: <name>`, with no question of its own. A login check runs only on request: access
// check, status (a result that is not ok, once in this time), and the answer "I renewed it" on the
// card. next and the stop hook run none. A check that says ok frees the tickets of the login.
const LOGIN_RECHECK_MS = 30 * 60_000;
const RENEWED = "I renewed it - check again";

// The checks of several logins run side by side, with one time limit of 5 seconds for all of them.
const LOGIN_CHECK_MS = 5_000;

// A small runner in a child process: it starts each check in its own process group, stops each one
// that passes the limit, and prints the results as JSON. No output of a check is kept or printed.
const LOGIN_RUNNER = `
const { spawn } = require("node:child_process");
const [cwd, limit, ...cmds] = process.argv.slice(1);
const out = cmds.map(() => null);
let left = cmds.length;
const end = () => { if (--left === 0) { process.stdout.write(JSON.stringify(out)); process.exit(0); } };
if (!left) end();
const kids = cmds.map((cmd, i) => {
  const c = spawn("/bin/sh", ["-c", cmd], { cwd, stdio: "ignore", detached: true });
  c.on("error", () => { if (!out[i]) { out[i] = { state: "unknown", note: "missing" }; end(); } });
  c.on("exit", (code) => { if (out[i]) return; out[i] = code === 0 ? { state: "ok" } : code === 126 || code === 127 ? { state: "unknown", note: "missing" } : code === null ? { state: "unknown", note: "timeout" } : { state: "expired" }; end(); });
  return c;
});
setTimeout(() => kids.forEach((c, i) => { if (!out[i]) { out[i] = { state: "unknown", note: "timeout" }; try { process.kill(-c.pid, "SIGKILL"); } catch {} end(); } }), Number(limit));
`;

/** Run the check commands of some logins side by side, within limitMs for all of them. Returns
 *  { name: { state: ok|expired|unknown, note? } }; note is "timeout" or "missing". */
function runLoginChecks(root, logins, limitMs) {
  const todo = logins.filter((l) => l.check);
  const results = Object.fromEntries(logins.filter((l) => !l.check).map((l) => [l.name, { state: "unknown" }]));
  if (!todo.length) return results;
  const r = spawnSync(process.execPath, ["-e", LOGIN_RUNNER, root, String(limitMs), ...todo.map((l) => l.check)], { encoding: "utf8", timeout: limitMs + 2_000 });
  let parsed = [];
  try {
    parsed = JSON.parse(r.stdout);
  } catch {}
  todo.forEach((l, i) => (results[l.name] = parsed[i] || { state: "unknown", note: "timeout" }));
  return results;
}

/** Run the checks of the named logins and keep each result, also unknown after the time limit: the
 *  same check runs once in 30 minutes. */
function checkLogins(root, names, limitMs = LOGIN_CHECK_MS) {
  const results = runLoginChecks(root, accessLogins(root).filter((l) => names.includes(l.name)), limitMs);
  const state = readAccessState(root);
  const checked = new Date().toISOString();
  for (const [name, result] of Object.entries(results)) state[name] = { ...result, checked };
  const file = path.join(root, HOME, ...ACCESS_STATE);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(state, null, 2) + "\n");
  return state;
}

/** The open tickets that wait on each login, not parked. */
function loginWaits(tickets) {
  const map = new Map();
  for (const t of tickets) if (OPEN_STATUSES.includes(t.status) && t.login && !t.parked) map.set(t.login, [...(map.get(t.login) || []), t]);
  return map;
}

/** Why the login wait of a ticket holds no more, or "": its login left the access list, has no
 *  check command, or its check command does not exist. Such a ticket is free work again. */
function loginGoneWhy(t, logins, state) {
  if (!t.login) return "";
  const login = logins.find((l) => l.name.toLowerCase() === t.login.toLowerCase());
  if (!login) return `The login ${t.login} is not in the access list any more, so ${t.id} is free.`;
  if (!login.check) return `The login ${t.login} has no check command any more, so ${t.id} is free.`;
  if (state[login.name]?.note === "missing") return `The check command of the login ${t.login} does not exist, so ${t.id} is free.`;
  return "";
}

/** Free the tickets of each login whose saved result is ok. Returns [{ item, login }]. */
function freeLoginTickets(root) {
  const state = readAccessState(root);
  const works = [...loginWaits(readTickets(root)).keys()].filter((name) => state[name]?.state === "ok");
  if (!works.length) return [];
  return withBoardLock(root, () => {
    const freed = [];
    for (const t of readTickets(root).filter((x) => works.includes(x.login))) {
      dropFields(root, t, (key) => key === "login" || key === "login-since");
      freed.push({ item: t.id, login: t.login });
    }
    return freed;
  });
}

/** status: check each login that tickets wait on, with no saved result or a result that is not ok
 *  and older than 30 minutes, side by side in 5 seconds; save each result and free the tickets of
 *  each login that works. The caller holds no lock. Returns [{ item, login }]. */
function refreshLogins(root) {
  const waits = loginWaits(readTickets(root));
  if (!waits.size) return [];
  const saved = readAccessState(root);
  const due = [...waits.keys()].filter((name) => !saved[name] || (saved[name].state !== "ok" && !(Date.now() - Date.parse(saved[name].checked || "") < LOGIN_RECHECK_MS)));
  if (due.length) checkLogins(root, due);
  return freeLoginTickets(root);
}

const freedLine = (freed) => `the login ${[...new Set(freed.map((f) => f.login))].join(", ")} works again: ${freed.map((f) => f.item).join(", ")} ${freed.length === 1 ? "is" : "are"} free work now.`;

/** ticket wait <id> --login "<name>": the ticket waits on a login of the access list. */
function waitOnLogin(root, id, given) {
  const name = oneLine(String(given), "--login").trim();
  const logins = accessLogins(root);
  const login = logins.find((l) => l.name.toLowerCase() === name.toLowerCase());
  if (!login) fail("unknown-login", `${JSON.stringify(name)} is not a login of "## Access" in ${PROJECT_RULES}. The logins: ${logins.length ? logins.map((l) => l.name).join(", ") : "none"}.`);
  if (!login.check) fail("login-no-check", `the login ${login.name} has no check command, so nothing can see when it works again. Add one to its line in "## Access" of ${PROJECT_RULES}: check: \`<a command that exits 0 while the login works>\``);
  // The saved result stands. A check runs only when no result is saved yet.
  const saved = readAccessState(root)[login.name];
  const result = saved?.state ? saved : checkLogins(root, [login.name])[login.name];
  const state = result.state;
  if (result.note === "missing") fail("login-check-missing", `the check command of ${login.name} does not exist on this machine (${login.check}). Correct the check: part of its line in "## Access" of ${PROJECT_RULES}.`);
  if (state === "ok") fail("login-works", `the saved result of ${login.name} is ok${saved?.checked ? ` (checked ${saved.checked.slice(0, 16).replace("T", " ")})` : ""}: the login works. Continue the work of ${id}. When it does not work, run ${FACTORY} access check, then wait again.`);
  withBoardLock(root, () => {
    const ticket = findTicket(root, id);
    if (!ticket) fail("no-such-ticket", `no ticket with id ${id}`);
    if (!OPEN_STATUSES.includes(ticket.status)) fail("not-open", `${ticket.id} is in ${ticket.status}: nothing waits on it`);
    setField(root, ticket, "login", login.name);
    if (!ticket.loginSince) setField(root, ticket, "login-since", new Date(attentionNow()).toISOString());
    const waiting = (loginWaits(readTickets(root)).get(login.name) || []).length;
    out(
      { status: "ok", command: "ticket wait", item: ticket.id, login: login.name, state, waiting, path: ticket.path },
      `${ticket.id} waits on the login ${login.name} (${state}). It is no question of its own: the question page has one card for the login, now with ${plural(waiting, "ticket")}. ` +
        `${FACTORY} access check frees the tickets when the login works. Do the other work now.`,
    );
  });
}

/** One card for each expired login with tickets that wait. */
function loginCards(root, tickets) {
  const state = readAccessState(root);
  const logins = accessLogins(root);
  return [...loginWaits(tickets.filter((t) => !loginGoneWhy(t, logins, state))).entries()]
    .filter(([name]) => state[name]?.state === "expired" || state[name]?.note === "timeout")
    .map(([name, waiting]) => {
      const line = (rulesSection(readRules(root), "Access") || []).find((l) => l.startsWith(`- ${name}:`)) || "";
      const renew = (line.match(/renews? by ([^,]+?)(?:,\s*check:|$)/i) || [])[1]?.trim() || logins.find((l) => l.name === name)?.check || "";
      const asked = waiting.map((t) => t.loginSince).filter(Boolean).sort()[0] || null;
      return {
        login: name,
        item: `L-${name}`,
        ticket: null,
        header: noColon(state[name]?.note === "timeout" ? `${name} login: the check did not answer` : `${name} login expired`),
        question: `${plural(waiting.length, "ticket")} wait`,
        titles: waiting.map((t) => t.title || t.id),
        tickets: waiting.map((t) => t.id),
        renew,
        ...(state[name]?.note === "timeout" ? { noAnswer: true } : {}),
        asked,
        session: null,
        needs: "access",
      };
    });
}

const loginOptions = (card) => [RENEWED, `${NOT_YET} - the ${plural(card.tickets.length, "ticket")} ${card.tickets.length === 1 ? "is" : "are"} parked until you open them`];

/** The answer to a login card: check the login again, or park its tickets. */
function applyLoginAnswer(root, card, a, stamp) {
  const said = String((Array.isArray(a.parts) && a.parts[0]) || a.raw || "").trim();
  if (sameText(said, RENEWED) || said.startsWith(RENEWED)) {
    const state = checkLogins(root, [card.login])[card.login].state;
    if (state !== "ok") return { item: card.item, header: card.header, answer: `still ${state}: the check of ${card.login} does not pass, and the card stays`, effect: "login" };
    const freed = freeLoginTickets(root);
    for (const f of freed) recordAnswerChange(root, { item: f.item, question: card.header, answer: `the ${card.login} login works again: the ticket is free`, session: "" });
    return { item: card.item, header: card.header, answer: `the ${card.login} login works: ${freed.map((f) => f.item).join(", ")} ${freed.length === 1 ? "is" : "are"} free`, effect: "login" };
  }
  if (said.startsWith(NOT_YET)) {
    withBoardLock(root, () => {
      for (const t of readTickets(root).filter((x) => card.tickets.includes(x.id))) {
        setField(root, t, "parked", stamp);
        setField(root, t, "parked-by", "login");
      }
    });
    return { item: card.item, header: card.header, answer: `${card.tickets.join(", ")} parked. ${FACTORY} ticket unpark <id> brings one back`, effect: "login", parked: false };
  }
  return null;
}

// ─────────────────────────────────────────── milestones in work, and the brief link (F143)

const MILESTONES_IN_WORK = 3;

/** The limit of milestones in work: `milestones-in-work:` in .factory/config, or 3. */
function milestonesInWorkLimit(root) {
  const n = Number(readConfig(root)["milestones-in-work"]);
  return Number.isInteger(n) && n > 0 ? n : MILESTONES_IN_WORK;
}

/** The ids of the milestones in work: a milestone with a ticket that an agent can work on now - in
 *  progress, or in review for a live proof with no recorded reason - and no hold on it: not
 *  parked, not in Later, not waiting on the user or on a login. Oldest first, by number. */
function milestonesInWork(tickets) {
  const free = (t) => !t.parked && !t.later && !t.waitingOn && !t.login;
  const agentWork = (t) => free(t) && (t.status === "in-progress" || (t.status === "in-review" && t.reviewWaits !== "user"));
  const by = new Map();
  for (const t of tickets) {
    if (!t.milestone) continue;
    const key = t.milestone.toUpperCase();
    by.set(key, [...(by.get(key) || []), t]);
  }
  return [...by.entries()]
    .filter(([, own]) => own.some(agentWork))
    .map(([id]) => id)
    .sort((a, b) => (Number(a.replace(/\D/g, "")) || 0) - (Number(b.replace(/\D/g, "")) || 0) || a.localeCompare(b));
}

// A line of the brief that fits each ticket says nothing of what must work. The rule, with no
// model: a line about the work items of the project itself - every, each, all, any, finish or
// close, then within 3 words ticket, tickets, backlog, open work or the board. A product sentence
// such as "A user sees each item of the cart" gets no warning.
const CATCH_ALL = /\b(?:every|each|all|any|finish|close)\b(?:\W+\w+){0,3}?\W+(?:tickets?|backlog|open\s+work|the\s+board)\b/i;

function catchAllWarnings(lines) {
  return lines.filter((l) => CATCH_ALL.test(l.text)).map((l) => `${l.id} fits each ticket: "${l.text}". A line of the brief says what must work for the user. Write it that way, or remove it.`);
}

// ─────────────────────────────────────────── where the user sees a plan

const PLAN_RECENT_MS = 24 * 60 * 60_000;

/** factory review --list: the plans that wait for the user or that changed in the last 24 hours,
 *  with the review address of one that a review shows now, then the 3 first lines of status. It
 *  opens no page and starts no process. */
function cmdReviewList(root) {
  const dir = path.join(root, PATHS.plans);
  let live = null;
  try {
    const st = JSON.parse(fs.readFileSync(path.join(root, HOME, "state", "review.json"), "utf8"));
    if (Number.isInteger(Number(st.pid)) && pidAlive(Number(st.pid)) && Array.isArray(st.pages)) live = { url: st.url || null, pages: st.pages.map((p) => projectRel(root, path.resolve(root, p))) };
  } catch {}
  const all = (fs.existsSync(dir) ? fs.readdirSync(dir) : [])
    .filter((f) => /\.(?:md|markdown)$/i.test(f) && `${PATHS.plans}${f}` !== QUESTION_PAGE)
    .flatMap((f) => {
      const rel = `${PATHS.plans}${f}`;
      const full = path.join(root, rel);
      const changed = fs.statSync(full).mtimeMs;
      const reviewing = Boolean(live?.pages.includes(rel));
      const answered = fs.existsSync(reviewFileFor(full));
      const text = fs.readFileSync(full, "utf8");
      // A plan with questions and no answer file waits for the user, at any age.
      const waits = !answered && countQuestionBlocks(text) > 0;
      const recent = Date.now() - changed <= PLAN_RECENT_MS;
      if (!reviewing && !waits && !recent) return [];
      const title = text.match(/^#\s+(.+)$/m)?.[1]?.trim() || f.replace(/\.(?:md|markdown)$/i, "");
      return [{ title, path: rel, changed: new Date(changed).toISOString(), review: reviewing ? live.url : null, answered, waits, recent }];
    })
    .sort((a, b) => Number(Boolean(b.review)) - Number(Boolean(a.review)) || b.changed.localeCompare(a.changed));
  // At most 10 old plans that wait; each plan of the last 24 hours and the one on the page now stay.
  let old = 0;
  const plans = all.filter((p) => p.review || p.recent || old++ < 10);
  const where = whereStanding(root, readTickets(root));
  const lines = whereLines(where);
  out(
    { status: "ok", command: "review --list", plans, where },
    (plans.length
      ? plans.map((p) => `${p.title}\n  ${p.path}${p.review ? `\n  on the review page now: ${p.review}` : p.answered ? "\n  the user answered it" : `\n  show it: ${FACTORY} review ${p.path}`}`).join("\n")
      : "No plan waits for the user, and no plan changed in the last 24 hours.") +
      `\n\n${lines.join("\n")}`,
  );
}

// ─────────────────────────────────────────── attention: what the questions cost the user (F122)

// Each question to the user leaves 2 lines in one append-only file: one when it is asked, one
// when it is answered. The file is local state, like questions.json: it holds question text,
// and an append-only file that each worktree writes does not merge. Each line is JSON:
//   { at, event: "asked", kind: "ask"|"wait"|"review", id, text, default? }
//   { at, event: "answered", kind, id, answer?, usedDefault?, asked?, questions?: [{ text, usedDefault }] }
//   { at, event: "closed", kind, id }      - the question left with no answer
//   { at, event: "answered", ..., usedDefault: true, byTimeLimit: true, minutes } - F120: the
//     time limit took the default; at is the end of the limit, not the time of the check
const ATTENTION_FILE = ["state", "attention.jsonl"];
const ATTENTION_DAYS = 7;

/** The time now. FACTORY_NOW sets it, so that a test gets exact numbers. */
function attentionNow() {
  const set = Date.parse(process.env.FACTORY_NOW || "");
  return Number.isFinite(set) ? set : Date.now();
}

/** One line in the attention file. A failed write never stops the command. */
function recordAttention(root, entry) {
  if (!root) return;
  try {
    const file = path.join(root, HOME, ...ATTENTION_FILE);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.appendFileSync(file, JSON.stringify({ at: new Date(attentionNow()).toISOString(), ...entry }) + "\n");
  } catch {}
}

/** True when the answer is the recorded default: the same words, or the word "default". */
function tookDefault(answer, dflt) {
  const norm = (s) => String(s || "").toLowerCase().replace(/\s+/g, " ").replace(/[.!]+$/, "").trim();
  if (!norm(dflt) || !norm(answer)) return false;
  return norm(answer) === norm(dflt) || ["default", "the default", "take the default"].includes(norm(answer));
}

/** The answered questions in the feedback of a plan review. An answer line that ends with
 *  "(your recommendation)" is the default. */
function reviewAnswers(feedback) {
  const found = [];
  let title = null;
  for (const line of String(feedback || "").split(/\r?\n/)) {
    const head = line.match(/^#{1,6}\s+Q\d+[.:]\s*(.+?)(?:\s*\(lines? [^)]*\))?\s*$/);
    const answer = line.match(/^Answer:\s*(.*)$/);
    if (head) title = head[1];
    else if (answer && title !== null) {
      found.push({ text: title, usedDefault: /\(your recommendation\)\s*$/.test(answer[1]) });
      title = null;
    } else if (/^#{1,6}\s/.test(line)) title = null;
  }
  return found;
}

/** The end of a plan review: an answer, or a page that closed with no answer. */
function reviewAttention(root, id, review) {
  if (!review || review.decision === "dismissed") return recordAttention(root, { event: "closed", kind: "review", id });
  recordAttention(root, { event: "answered", kind: "review", id, ...(typeof review.at === "string" ? { at: review.at } : {}), questions: reviewAnswers(review.feedback) });
}

/** The topic of a question: for a plan question, the title before the first colon. For each
 *  other question, and for a plan title with no colon, the first 3 words. */
function questionTopic(kind, text) {
  const t = String(text || "").replace(/\s+/g, " ").trim();
  const colon = t.indexOf(":");
  const head = kind === "review" && colon > 0 ? t.slice(0, colon) : t.split(" ").slice(0, 3).join(" ");
  return head.replace(/[?.!,;:]+$/, "").trim();
}

/** The cost of the questions in the last 7 days, read from the attention file. Work facts
 *  only: it counts minutes that passed, and it estimates nothing. */
function attentionNumbers(root) {
  const now = attentionNow();
  const from = now - ATTENTION_DAYS * 86_400_000;
  let raw = "";
  try {
    raw = fs.readFileSync(path.join(root, HOME, ...ATTENTION_FILE), "utf8");
  } catch {}
  const events = raw.split("\n").flatMap((line) => {
    try {
      const e = JSON.parse(line);
      const t = Date.parse(e.at);
      return e && e.kind && e.id && Number.isFinite(t) && t <= now ? [{ ...e, t }] : [];
    } catch {
      return [];
    }
  }).map((e, i) => ({ ...e, i })).sort((a, b) => a.t - b.t || a.i - b.i);

  // Pair each asked line with the next answered or closed line of the same question.
  const open = new Map();
  const waits = [];
  for (const e of events) {
    const key = `${e.kind}:${e.id}`;
    let w = open.get(key);
    if (e.event === "asked") {
      // A question asked again while it is open is the same wait.
      if (w) Object.assign(w, { text: e.text || w.text, default: e.default || "" });
      else {
        w = { kind: e.kind, text: e.text || "", default: e.default || "", asked: e.t, end: null, answers: null };
        open.set(key, w);
        waits.push(w);
      }
      continue;
    }
    if (e.event !== "answered" && e.event !== "closed") continue;
    if (!w) {
      // A question from before this file: its answer line carries the asked time.
      const asked = Date.parse(e.asked);
      if (e.event !== "answered" || !Number.isFinite(asked) || asked > e.t) continue;
      w = { kind: e.kind, text: e.text || "", default: e.default || "", asked, end: null, answers: null };
      waits.push(w);
    }
    open.delete(key);
    w.end = e.t;
    // F120: the time limit took the default. The wait ends, but the user gave no answer: it
    // counts for the blocked time, not for the answers, the median or the default share.
    if (e.event === "answered" && e.byTimeLimit) continue;
    if (e.event === "answered") {
      const mark = (v) => (typeof v === "boolean" ? v : null);
      w.answers = e.kind === "review" && Array.isArray(e.questions) && e.questions.length
        ? e.questions.map((q) => ({ text: String(q.text || ""), usedDefault: mark(q.usedDefault) }))
        : [{ text: w.text, usedDefault: mark(e.usedDefault) }];
    }
  }

  const recent = waits.filter((w) => (w.end ?? now) >= from);
  const answered = recent.filter((w) => w.answers);
  // Blocked time: the minutes with 1 or more open waits. An ask with a default holds no work.
  const spans = recent
    .filter((w) => w.kind !== "ask" || !w.default)
    .map((w) => [Math.max(w.asked, from), w.end ?? now])
    .sort((a, b) => a[0] - b[0]);
  let blockedMs = 0;
  let reach = -Infinity;
  for (const [start, end] of spans) {
    if (end > reach) blockedMs += end - Math.max(start, reach);
    reach = Math.max(reach, end);
  }
  const times = answered.map((w) => w.end - w.asked).sort((a, b) => a - b);
  const mid = times.length >> 1;
  const medianMs = !times.length ? null : times.length % 2 ? times[mid] : (times[mid - 1] + times[mid]) / 2;
  const marks = answered.flatMap((w) => w.answers).filter((a) => a.usedDefault !== null);
  const defaults = marks.filter((a) => a.usedDefault).length;

  // A topic where the last 3 answers were the default, with the last one in the 7 days.
  const topics = new Map();
  for (const w of waits.filter((x) => x.answers).sort((a, b) => a.end - b.end)) {
    for (const a of w.answers) {
      const topic = questionTopic(w.kind, a.text);
      if (a.usedDefault === null || !topic) continue;
      const seen = topics.get(topic.toLowerCase()) || { topic, run: 0, last: 0 };
      topics.set(topic.toLowerCase(), { topic, run: a.usedDefault ? seen.run + 1 : 0, last: w.end });
    }
  }
  return {
    days: ATTENTION_DAYS,
    questions: recent.reduce((n, w) => n + (w.answers ? w.answers.length : 1), 0),
    answered: answered.reduce((n, w) => n + w.answers.length, 0),
    blockedMinutes: Math.round(blockedMs / 60_000),
    medianAnswerMinutes: medianMs === null ? null : Math.round(medianMs / 60_000),
    defaultAnswers: defaults,
    comparedAnswers: marks.length,
    defaultShare: marks.length ? Math.round((defaults / marks.length) * 100) / 100 : null,
    defaultTopics: [...topics.values()].filter((t) => t.run >= 3 && t.last >= from).map((t) => ({ topic: t.topic, times: t.run })).sort((a, b) => b.times - a.times || a.topic.localeCompare(b.topic)),
  };
}

