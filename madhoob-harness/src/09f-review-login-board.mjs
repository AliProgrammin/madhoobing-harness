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
}

/** The kind and reason that a move to in-review records: --waits and --why, or proof. */
function reviewAtMove(flags) {
  const kind = flags?.waits === undefined ? "proof" : String(flags.waits).toLowerCase();
  if (!REVIEW_KINDS.includes(kind)) fail("bad-args", `--waits takes one of: ${REVIEW_KINDS.join(", ")}`, { command: "factory help ticket" });
  return { kind, why: flags?.why ? oneLine(String(flags.why), "--why").replace(/\s+/g, " ").trim() : "" };
}

/** factory ticket review <id> proof|user|ticket ["<why or which ticket>"] [--cannot "<why>"] */
function cmdTicketReview(root, positional, flags) {
  const [id, given, ...rest] = positional;
  const usage = `${FACTORY} ticket review <id> proof|user|ticket ["<why, or which ticket>"]   # or proof --cannot "<why, and what is needed>"`;
  const kind = String(given || "").toLowerCase();
  if (!id || !REVIEW_KINDS.includes(kind)) fail("bad-args", usage, { command: "factory help ticket" });
  const why = oneLine(rest.join(" "), "the reason").replace(/\s+/g, " ").trim();
  const cannot = flags.cannot === undefined ? null : oneLine(String(flags.cannot), "--cannot").replace(/\s+/g, " ").trim();
  if (cannot !== null && kind !== "proof") fail("bad-args", "--cannot goes with proof: it records why an agent cannot prove the ticket now");
  if (cannot === "") fail("bad-args", `say why you cannot prove it now, and what is needed: ${usage}`);
  // A login that expired is no reason in words: the ticket waits on the login, and one card asks for it.
  const login = cannot ? accessLogins(root).find((l) => new RegExp(`(^|[^\\w])${l.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^\\w]|$)`, "i").test(cannot)) : null;
  if (login) fail("use-login", `the reason names the login ${login.name}. A ticket that needs a login waits on it, and one card asks the user: ${FACTORY} ticket wait ${id} --login "${login.name}"`, { command: `${FACTORY} ticket wait ${id} --login "${login.name}"` });
  withBoardLock(root, () => {
    const tickets = readTickets(root);
    const ticket = tickets.find((t) => t.id.toUpperCase() === String(id).toUpperCase());
    if (!ticket) fail("no-such-ticket", `no ticket with id ${id}`);
    if (!OPEN_STATUSES.includes(ticket.status)) fail("not-open", `${ticket.id} is in ${ticket.status}: only open work waits in review`);
    if (kind === "ticket") {
      const named = (why.match(/\b[FBC]\d{3,}\b/gi) || []).map((x) => x.toUpperCase());
      if (!named.length || !named.every((n) => tickets.some((t) => t.id.toUpperCase() === n) && n !== ticket.id.toUpperCase())) {
        fail("bad-args", `name the ticket that ${ticket.id} waits for: ${FACTORY} ticket review ${ticket.id} ticket "<id of the other ticket>"`);
      }
    }
    guardHeld(root, ticket, flags);
    setReviewWaits(root, ticket, kind, why);
    if (cannot) setField(root, ticket, "review-cannot", `${new Date(attentionNow()).toISOString()} ${redact(root, cannot)}`);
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
function runLoginCheck(root, login) {
  if (!login.check) return "unknown";
  const r = spawnSync(login.check, { cwd: root, shell: true, stdio: "ignore", timeout: ACCESS_LIMIT_MS, killSignal: "SIGKILL" });
  const known = r.status !== null && !r.error && r.status !== 126 && r.status !== 127;
  return !known ? "unknown" : r.status === 0 ? "ok" : "expired";
}

/** Run the checks of the named logins and keep the states. */
function checkLogins(root, names) {
  const state = readAccessState(root);
  const checked = new Date().toISOString();
  for (const login of accessLogins(root).filter((l) => names.includes(l.name))) state[login.name] = { state: runLoginCheck(root, login), checked };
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
 *  the tickets of each login that works. Returns [{ item, login }]. */
function refreshLogins(root) {
  const waits = loginWaits(readTickets(root));
  if (!waits.size) return [];
  const before = readAccessState(root);
  const due = [...waits.keys()].filter((name) => !(Date.now() - Date.parse(before[name]?.checked || "") < LOGIN_RECHECK_MS));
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
  const state = checkLogins(root, [login.name])[login.name].state;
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
    .filter(([name]) => state[name]?.state === "expired")
    .map(([name, waiting]) => {
      const line = (rulesSection(readRules(root), "Access") || []).find((l) => l.startsWith(`- ${name}:`)) || "";
      const renew = (line.match(/renews? by ([^,]+?)(?:,\s*check:|$)/i) || [])[1]?.trim() || logins.find((l) => l.name === name)?.check || "";
      const asked = waiting.map((t) => t.loginSince).filter(Boolean).sort()[0] || null;
      return {
        login: name,
        item: `L-${name}`,
        ticket: null,
        header: noColon(`${name} login expired`),
        question: `${plural(waiting.length, "ticket")} wait`,
        titles: waiting.map((t) => t.title || t.id),
        tickets: waiting.map((t) => t.id),
        renew,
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

/** The ids of the milestones in work: a ticket in progress or in review, or a done ticket and
 *  open work. Oldest first, by number. */
function milestonesInWork(tickets) {
  const by = new Map();
  for (const t of tickets) {
    if (!t.milestone) continue;
    const key = t.milestone.toUpperCase();
    by.set(key, [...(by.get(key) || []), t]);
  }
  return [...by.entries()]
    .filter(([, own]) => own.some((t) => t.status === "in-progress" || t.status === "in-review") || (own.some((t) => t.status === "done") && own.some((t) => OPEN_STATUSES.includes(t.status))))
    .map(([id]) => id)
    .sort((a, b) => (Number(a.replace(/\D/g, "")) || 0) - (Number(b.replace(/\D/g, "")) || 0) || a.localeCompare(b));
}

// A line of the brief that fits each ticket says nothing of what must work. The rule, with no
// model: a line that names all the work (every, each, all, any + ticket, task, item, issue or
// work), everything, or the backlog or the board as a whole.
const CATCH_ALL = /\b(?:every|each|all|any)\s+(?:of\s+the\s+)?(?:open\s+|other\s+|remaining\s+)?(?:tickets?|tasks?|items?|issues?|work)\b|\beverything\b|\b(?:the\s+)?(?:whole\s+|entire\s+)?(?:backlog|board)\b/i;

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
  const plans = (fs.existsSync(dir) ? fs.readdirSync(dir) : [])
    .filter((f) => /\.(?:md|markdown)$/i.test(f) && `${PATHS.plans}${f}` !== QUESTION_PAGE)
    .flatMap((f) => {
      const rel = `${PATHS.plans}${f}`;
      const full = path.join(root, rel);
      const changed = fs.statSync(full).mtimeMs;
      const reviewing = Boolean(live?.pages.includes(rel));
      const answered = fs.existsSync(reviewFileFor(full)) && fs.statSync(reviewFileFor(full)).mtimeMs >= changed;
      if (!reviewing && Date.now() - changed > PLAN_RECENT_MS) return [];
      const title = fs.readFileSync(full, "utf8").match(/^#\s+(.+)$/m)?.[1]?.trim() || f.replace(/\.(?:md|markdown)$/i, "");
      return [{ title, path: rel, changed: new Date(changed).toISOString(), review: reviewing ? live.url : null, answered }];
    })
    .sort((a, b) => Number(Boolean(b.review)) - Number(Boolean(a.review)) || b.changed.localeCompare(a.changed));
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
