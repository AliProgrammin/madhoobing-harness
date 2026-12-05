// ─────────────────────────────────────────── a ticket in review is work (F141)

// A ticket in review waits for one thing: a live proof that an agent can run (proof), a try by the
// user (user), or another ticket (ticket). A proof ticket is free work for an agent; the other two
// hold no stop. With no word from the agent, the move to in-review records proof: "an agent can
// prove it" is the safe reading for the time of the user.
const REVIEW_KINDS = ["proof", "user", "ticket"];
// An agent that cannot prove a ticket now records why. The reason holds for this long.
const CANNOT_PROVE_MS = 24 * 60 * 60_000;

/** The time of a recorded "cannot prove it now", or null. */
const cannotAt = (t) => {
  const at = Date.parse(String(t.reviewCannot || "").split(" ")[0]);
  return Number.isFinite(at) ? at : null;
};

/** True while the reason of an agent that cannot prove a ticket holds. */
const cannotHolds = (t) => {
  const at = cannotAt(t);
  return at !== null && attentionNow() - at < CANNOT_PROVE_MS;
};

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
  if (ticket.reviewCannot) setField(root, ticket, "review-cannot", "");
  // The count of reasons in a row ends when the ticket waits for something else.
  if (kind !== "proof" && ticket.reviewCannots) setField(root, ticket, "review-cannots", "");
}

/** A ticket in review that waits for other tickets waits for a live proof again when each of them
 *  is done or cancelled. next and status run it. */
function releaseReviewWaits(root) {
  const tickets = readTickets(root);
  const closed = (id) => tickets.some((t) => t.id.toUpperCase() === id && ["done", "cancelled"].includes(t.status)) || !tickets.some((t) => t.id.toUpperCase() === id);
  const free = tickets.filter((t) => t.status === "in-review" && t.reviewWaits === "ticket" && namedTickets(t.reviewWhy).every(closed));
  if (!free.length) return [];
  return withBoardLock(root, () => {
    for (const t of free) setField(root, t, "review-waits", "proof");
    return free.map((t) => t.id);
  });
}

/** The kind and reason that a move to in-review records: --waits and --why, or proof. */
function reviewAtMove(flags) {
  const kind = flags?.waits === undefined ? "proof" : String(flags.waits).toLowerCase();
  if (!REVIEW_KINDS.includes(kind)) fail("bad-args", `--waits takes one of: ${REVIEW_KINDS.join(", ")}`, { command: "factory help ticket" });
  return { kind, why: flags?.why ? oneLine(String(flags.why), "--why").replace(/\s+/g, " ").trim() : "" };
}

const words5 = (text) => String(text || "").split(/\s+/).filter((w) => /[A-Za-z]/.test(w)).length >= 5;
// A third "cannot prove it now" in a row is refused: the agent proves it, or hands it to the owner.
const CANNOT_MAX = 2;

/** The ids that a ticket in review waits for: open tickets other than itself, named in the reason. */
const namedTickets = (why) => [...new Set((String(why || "").match(/\b[FBC]\d{3,}\b/gi) || []).map((x) => x.toUpperCase()))];

/** Refuse a review kind with no real reason: a ticket names an open ticket, a try by the owner says
 *  what only the owner can try, in 5 words or more. */
function checkReview(tickets, ticket, kind, why) {
  if (kind === "ticket") {
    const named = namedTickets(why);
    const open = (n) => tickets.some((t) => t.id.toUpperCase() === n && !["done", "cancelled"].includes(t.status));
    if (!named.length || !named.every((n) => n !== ticket.id.toUpperCase() && open(n))) {
      fail("bad-args", `name the open ticket that ${ticket.id} waits for (not done, not cancelled, not itself): --why "<id of the other ticket>"`);
    }
  }
  if (kind === "user" && !words5(why)) {
    fail("bad-args", `say what only the owner can try, and why an agent cannot, in 5 words or more: ${FACTORY} ticket review ${ticket.id} user --why "<what only you can try, and why I cannot>"`);
  }
}

/** factory ticket review <id> proof|user|ticket [--why "<why, or which ticket>"] [--cannot "<why>"] */
function cmdTicketReview(root, positional, flags) {
  const [id, given, ...rest] = positional;
  const usage = `${FACTORY} ticket review <id> proof|user|ticket [--why "<why, or which ticket>"]   # or proof --cannot "<why, and what is needed>"`;
  const kind = String(given || "").toLowerCase();
  if (!id || !REVIEW_KINDS.includes(kind)) fail("bad-args", usage, { command: "factory help ticket" });
  const why = oneLine(flags.why !== undefined ? String(flags.why) : rest.join(" "), "the reason").replace(/\s+/g, " ").trim();
  const cannot = flags.cannot === undefined ? null : oneLine(String(flags.cannot), "--cannot").replace(/\s+/g, " ").trim();
  if (cannot !== null && kind !== "proof") fail("bad-args", "--cannot goes with proof: it records why an agent cannot prove the ticket now");
  if (cannot !== null && !words5(cannot)) fail("bad-args", `say why you cannot prove it now, and what is needed, in 5 words or more: ${usage}`);
  // A login that expired is no reason in words: the ticket waits on the login, and one card asks for
  // it. Only a login of the access list, named as a whole word, that has a check command.
  const login = cannot ? accessLogins(root).find((l) => l.check && new RegExp(`(^|[^\\w])${l.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^\\w]|$)`, "i").test(cannot)) : null;
  if (login) fail("use-login", `the reason names the login ${login.name}. A ticket that needs a login waits on it, and one card asks the user: ${FACTORY} ticket wait ${id} --login "${login.name}"`, { command: `${FACTORY} ticket wait ${id} --login "${login.name}"` });
  withBoardLock(root, () => {
    const tickets = readTickets(root);
    const ticket = tickets.find((t) => t.id.toUpperCase() === String(id).toUpperCase());
    if (!ticket) fail("no-such-ticket", `no ticket with id ${id}`);
    if (!OPEN_STATUSES.includes(ticket.status)) fail("not-open", `${ticket.id} is in ${ticket.status}: only open work waits in review`);
    checkReview(tickets, ticket, kind, why);
    if (cannot && ticket.reviewCannots >= CANNOT_MAX) {
      fail("cannot-again", `${ticket.id} has ${ticket.reviewCannots} reasons in a row why it cannot be proved now. Prove it, or hand it to the owner: ${FACTORY} ticket review ${ticket.id} user --why "<what only you can try, and why I cannot>"`);
    }
    guardHeld(root, ticket, flags);
    setReviewWaits(root, ticket, kind, why);
    if (cannot) {
      setField(root, ticket, "review-cannot", `${new Date(attentionNow()).toISOString()} ${redact(root, cannot)}`);
      setField(root, ticket, "review-cannots", String(ticket.reviewCannots + 1));
    }
    const words = {
      proof: cannot
        ? `${ticket.id} waits for a live proof, and you cannot prove it now: ${cannot}. next gives it again after 24 hours.`
        : `${ticket.id} waits for a live proof by an agent: it is free work, and next gives it before new work.`,
      user: `${ticket.id} waits for the user to try it. It holds no stop.`,
      ticket: `${ticket.id} waits for ${why}. It holds no stop.`,
    }[kind];
    out({ status: "ok", command: "ticket review", item: ticket.id, waits: kind, why: why || null, ...(cannot ? { cannot } : {}), path: ticket.path }, words);
  });
}

/** The proof tickets of the board, for the 3 lines: their count and the age of the oldest. */
function proofWaitsStanding(root, tickets) {
  const proof = tickets.filter((t) => t.status === "in-review" && t.reviewWaits === "proof");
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

/** The hint of next for a proof ticket. */
const proofHint = (t) =>
  `${t.id} waits for a live proof. Prove each "Done when" line on the environment that it names: run it there, keep a screenshot or a log, and record it with ${FACTORY} ticket evidence ${t.id} <path> "<what it shows, on which environment>". Then ${FACTORY} ticket move ${t.id} done. If you cannot prove it now: ${FACTORY} ticket review ${t.id} proof --cannot "<why, and what is needed>".`;

/** The old tickets in review with no field, said one time for each list of them. */
function reviewUnset(root, tickets, { mark }) {
  const ids = tickets.filter((t) => t.status === "in-review" && !t.reviewWaits).map((t) => t.id);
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
  return { tickets: ids, hint: `${plural(ids.length, "ticket")} in review ${ids.length === 1 ? "says" : "say"} nothing of what ${ids.length === 1 ? "it waits" : "they wait"} for: ${ids.join(", ")}. Set it for each one: ${FACTORY} ticket review <id> proof|user|ticket ["<why, or which ticket>"]. proof is work for an agent; user and ticket hold no stop.` };
}

// ─────────────────────────────────────────── a ticket waits on a login (F142)

// A login that expired is one card, not one question for each ticket. A ticket that needs it
// records `login: <name>`, with no question of its own. next, status and the stop check run the
// check of such a login when its last result is older than this, and free the tickets when it works.
const LOGIN_RECHECK_MS = 30 * 60_000;
const RENEWED = "I renewed it - check again";

/** Run the check command of one login: ok, expired or unknown. No output is kept or printed. */
// A check that next, status or ticket wait runs answers within this time, or counts as unknown.
const LOGIN_CHECK_MS = 5_000;

/** Run the check command of one login: { state: ok|expired|unknown, note? }. note is "timeout"
 *  or "missing" (the command does not exist). No output is kept or printed. */
function runLoginCheck(root, login) {
  if (!login.check) return { state: "unknown" };
  const r = spawnSync(login.check, { cwd: root, shell: true, stdio: "ignore", timeout: LOGIN_CHECK_MS, killSignal: "SIGKILL" });
  if (r.error?.code === "ETIMEDOUT" || (r.status === null && r.signal)) return { state: "unknown", note: "timeout" };
  if (r.error || r.status === 126 || r.status === 127) return { state: "unknown", note: "missing" };
  return { state: r.status === 0 ? "ok" : "expired" };
}

/** Run the checks of the named logins and keep the states. */
function checkLogins(root, names) {
  const state = readAccessState(root);
  const checked = new Date().toISOString();
  // Each result is saved, also unknown after a time limit: the same check runs once in 30 minutes.
  for (const login of accessLogins(root).filter((l) => names.includes(l.name))) state[login.name] = { ...runLoginCheck(root, login), checked };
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

/** Check each login that tickets wait on when its last result is older than 30 minutes, and free
 *  the tickets of each login that works. With check false (next --peek, which the stop hook runs)
 *  no check runs: the saved result decides. Returns [{ item, login }]. */
function refreshLogins(root, { check = true } = {}) {
  const waits = loginWaits(readTickets(root));
  if (!waits.size) return [];
  const before = readAccessState(root);
  const due = check ? [...waits.keys()].filter((name) => !(Date.now() - Date.parse(before[name]?.checked || "") < LOGIN_RECHECK_MS)) : [];
  const state = due.length ? checkLogins(root, due) : before;
  const free = [...waits.entries()].filter(([name]) => state[name]?.state === "ok");
  if (!free.length) return [];
  return withBoardLock(root, () => {
    const freed = [];
    for (const [name] of free) {
      for (const t of readTickets(root).filter((x) => x.login === name)) {
        dropFields(root, t, (key) => key === "login" || key === "login-since");
        freed.push({ item: t.id, login: name });
      }
    }
    return freed;
  });
}

const freedLine = (freed) => `the login ${[...new Set(freed.map((f) => f.login))].join(", ")} works again: ${freed.map((f) => f.item).join(", ")} ${freed.length === 1 ? "is" : "are"} free work now.`;

/** ticket wait <id> --login "<name>": the ticket waits on a login of the access list. */
function waitOnLogin(root, id, given) {
  const name = oneLine(String(given), "--login").trim();
  const logins = accessLogins(root);
  const login = logins.find((l) => l.name.toLowerCase() === name.toLowerCase());
  if (!login) fail("unknown-login", `${JSON.stringify(name)} is not a login of "## Access" in ${PROJECT_RULES}. The logins: ${logins.length ? logins.map((l) => l.name).join(", ") : "none"}.`);
  if (!login.check) fail("login-no-check", `the login ${login.name} has no check command, so nothing can see when it works again. Add one to its line in "## Access" of ${PROJECT_RULES}: check: \`<a command that exits 0 while the login works>\``);
  // A result younger than 30 minutes stands: the same check runs once in 30 minutes.
  const saved = readAccessState(root)[login.name];
  const result = Date.now() - Date.parse(saved?.checked || "") < LOGIN_RECHECK_MS ? saved : checkLogins(root, [login.name])[login.name];
  const state = result.state;
  if (result.note === "missing") fail("login-check-missing", `the check command of ${login.name} does not exist on this machine (${login.check}). Correct the check: part of its line in "## Access" of ${PROJECT_RULES}.`);
  if (state === "ok") fail("login-works", `the check of ${login.name} passes now: the login works. Continue the work of ${id}.`);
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
        `next checks the login every 30 minutes and frees the tickets when it works. Do the other work now.`,
    );
  });
}

/** One card for each expired login with tickets that wait. */
function loginCards(root, tickets) {
  const state = readAccessState(root);
  const logins = accessLogins(root);
  return [...loginWaits(tickets).entries()]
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
    const freed = refreshLogins(root);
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
  const agentWork = (t) => free(t) && (t.status === "in-progress" || (t.status === "in-review" && (!t.reviewWaits || t.reviewWaits === "proof") && !cannotHolds(t)));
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
