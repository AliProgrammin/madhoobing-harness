// ─────────────────────────────────────────── questions: the gate and the question page (F126)

// An agent asks the user only for one of these reasons. Each other doubt is the agent's to
// decide: it takes a default, records it with memory add, and continues. The gate is in the
// CLI, so it holds for each host.
const NEEDS_REASONS = [
  ["money", "a paid run, a larger budget or a new paid service"],
  ["access", "a token, an account or a login that only the user can get"],
  ["no-undo", "a deletion of data, a change of a live app, or a message to people outside"],
  ["people", "a step that needs another person, for example IT or security"],
  ["direction", "the product direction: what to build, and for whom"],
  ["look", "a choice between designs"],
  ["limit", "a stated limit or rule that you want to bend"],
];
const NEEDS_NAMES = NEEDS_REASONS.map(([name]) => name);
// F128: a question outside the 7 reasons. It needs --why, and the card says so.
const NEEDS_OTHER = "other";

// For these reasons the default is what occurs with no answer, so it must be the safe path.
const SAFE_DEFAULT_REASONS = ["money", "no-undo", "limit"];
// A risky word is safe only when the word itself is negated: "do not deploy", "no deploy",
// "never push", "I delete nothing". A "no", "wait" or "keep" in an earlier part of the text does
// not count: "If no reply, deploy" and "keep the backup and wipe the table" are refused.
const NEGATED_BEFORE = /(?:\b(?:not|never|no)|n't)\s+$/i;
const NEGATED_AFTER = /^\s+(?:nothing|none|no one|nobody)\b/i;

const decideYourself = () => `If none fits, do not ask. Decide yourself, record the decision with ${FACTORY} memory add, and continue.`;

/** The first risky word of a default that is not negated itself, or null. The word list cannot
 *  be complete: the real guard is that a question for these reasons means no with no answer. */
function unsafeDefault(dflt) {
  const text = String(dflt || "");
  for (const [topic, pattern] of NO_UNDO_WORDS) {
    for (const m of text.matchAll(new RegExp(pattern.source, pattern.flags.replace("g", "") + "g"))) {
      const negated = NEGATED_BEFORE.test(text.slice(0, m.index)) || NEGATED_AFTER.test(text.slice(m.index + m[0].length));
      if (!negated) return { word: m[0], topic };
    }
  }
  return null;
}

const flat = (value, what) => oneLine(String(value ?? ""), what).replace(/\s+/g, " ").trim();

/** The gate of ask and ticket wait: a reason from NEEDS_REASONS (or other with --why), 0 to 4
 *  options or --yes, and for money, no-undo and limit a default that is the safe path and a card
 *  with buttons. It refuses, or returns { needs, options, yes, recommend, why }. */
function needsGate(flags, dflt, command) {
  const needs = String(flags.needs || "").trim().toLowerCase();
  if (!NEEDS_NAMES.includes(needs) && needs !== NEEDS_OTHER) {
    const list = NEEDS_REASONS.map(([name, means]) => `  ${name.padEnd(10)} ${means}`).join("\n");
    fail(
      "needs-reason",
      `${needs ? `"${flags.needs}" is not a reason` : "this question names no reason"}. Ask the user only for one of these 7 reasons, with --needs <reason>:\n${list}\n${decideYourself()}`,
      { command: `${command} --needs <reason>`, reasons: NEEDS_REASONS.map(([name, means]) => ({ name, means })) },
    );
  }
  const why = flat(flags.why, "the why text");
  if (needs === NEEDS_OTHER && !why) {
    fail("needs-why", `--needs other needs --why "<why none of the 7 reasons fits>". If you cannot say why, do not ask. ${decideYourself()}`, { command: `${command} --needs other --why "<why none of the 7 fits>"` });
  }
  if (why && needs !== NEEDS_OTHER) fail("bad-args", "--why goes only with --needs other");
  const options = (Array.isArray(flags.option) ? flags.option : []).map((o) => flat(o, "an option")).filter(Boolean);
  if (options.length > 4) fail("bad-args", `give 0 to 4 options, not ${options.length}`);
  for (const o of options) {
    if (o.includes("|")) fail("bad-args", `an option cannot contain "|": ${o}`);
    if (!optionLabel(o)) fail("bad-args", `an option starts with its label: --option "<label> - <detail>"`);
  }
  if (flags.yes === true) fail("bad-args", `--yes needs the text of what occurs on yes: --yes "<what occurs>"`);
  const yes = flags.yes ? flat(flags.yes, "the yes text") : "";
  if (yes && options.length) fail("bad-args", "give --yes for a yes-no card, or --option for a choice card, not both");
  if (SAFE_DEFAULT_REASONS.includes(needs) && dflt) {
    const hit = unsafeDefault(dflt);
    if (hit) {
      fail(
        "unsafe-default",
        `the default is refused: "${hit.word}" names ${hit.topic}. A question for the reason ${needs} takes its default when the user does not answer, so the default must be the safe path. ` +
          `Name a default that spends nothing, deletes nothing, sends nothing and bends no rule, for example "I wait and do not start it".`,
      );
    }
  }
  // F128: each card has real choices, as a grilling question has. The user sees on each button
  // what occurs. The review page has its own field for free text.
  if (!yes && !options.length) {
    fail(
      "needs-choices",
      `this question has no choices. Write the real choices that the user can pick, each with what occurs: ` +
        `--yes "<what occurs on yes>" for a yes-no card (Yes, No, Not yet), or 2 to 4 --option "<label> - <what it means and what it costs>". ` +
        `Example: for "Which domain do app links use?" give one option for each candidate domain, with what occurs with it. Add --recommend "<label>" for the choice that you recommend.`,
      { command: `${command} --needs ${needs} --option "<label> - <what it means and what it costs>" --option "<label> - <what it means and what it costs>" --recommend "<label>"` },
    );
  }
  if (options.length === 1) fail("bad-args", `give 2 to 4 options, not 1. For one action, use --yes "<what occurs on yes>"`);
  const asked = flags.recommend !== undefined ? flat(flags.recommend, "the recommended choice") : "";
  let recommend = "";
  if (asked) {
    if (sameText(asked, NOT_YET) || sameText(optionLabel(asked), NOT_YET)) fail("bad-args", `--recommend cannot name "${NOT_YET}": recommend a real choice`);
    if (yes) {
      if (!["yes", "no"].includes(asked.toLowerCase())) fail("bad-args", `--recommend on a yes-no card is yes or no, not "${asked}"`);
      recommend = asked.toLowerCase();
    } else if (options.length) {
      const hit = options.find((o) => sameText(optionLabel(o), asked) || sameText(o, asked));
      if (!hit) fail("bad-args", `--recommend names no option: "${asked}". Give the label of one --option.`);
      recommend = optionLabel(hit);
    }
  }
  return { needs, options, yes, recommend, why };
}

// ─────────────────────────────────────────── the fields of a wait

// The fields of a wait on a ticket. They leave together: on an answer, a move, the 3 day rule.
// "Not yet" keeps each one under parked-<field>, so that unpark brings the card back as it was.
const WAIT_FIELDS = ["waiting-on", "tried", "context", "undo", "waiting-since", "needs", "options", "asked-by", "yes", "recommend", "why", "blocker", "rechecked"];

function waitField(t, key) {
  const value = { "waiting-on": t.waitingOn, tried: t.tried, context: t.context, undo: t.undo, "waiting-since": t.waitingSince, needs: t.needs, options: (t.options || []).join(" | "), "asked-by": t.askedBy, yes: t.yes, recommend: t.recommend, why: t.why, blocker: t.blocker, rechecked: t.rechecked }[key];
  return String(value || "");
}

/** Clear each field of the wait of a ticket. */
function clearWait(root, ticket) {
  for (const key of WAIT_FIELDS) if (waitField(ticket, key)) setField(root, ticket, key, "");
}

/** Take frontmatter lines out of a ticket. setField keeps an empty key; this removes the line. */
function dropFields(root, ticket, test) {
  const file = path.join(root, ticket.path);
  const text = fs.readFileSync(file, "utf8");
  const m = text.match(FRONT_RE);
  if (!m) return;
  const eol = m[0].match(/\r\n?|\n/)[0];
  const front = m[1].split(/\r\n?|\n/).filter((line) => !test((line.match(/^([A-Za-z][\w-]*):/) || [])[1] || ""));
  const temp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(temp, `---${eol}${front.join(eol)}${eol}---${eol}` + text.slice(m[0].length));
  fs.renameSync(temp, file);
}

/** The parked-* fields of a ticket, as they are in the file. */
function parkedFields(root, ticket) {
  const m = fs.readFileSync(path.join(root, ticket.path), "utf8").match(FRONT_RE);
  const kept = {};
  for (const line of (m ? m[1] : "").split(/\r\n?|\n/)) {
    const kv = line.match(/^parked-([\w-]+):\s*(.*)$/);
    if (kv && kv[2].trim() && WAIT_FIELDS.includes(kv[1])) kept[kv[1]] = kv[2].trim();
  }
  return kept;
}

/** Park a ticket: the wait moves to parked-* fields, and next gives the ticket to nobody.
 *  values names the wait when it is not on the ticket yet (a known "not yet" blocker). */
function parkTicket(root, ticket, stamp, values = null) {
  for (const key of WAIT_FIELDS) {
    const v = values ? String(values[key] || "") : waitField(ticket, key);
    if (v) setField(root, ticket, `parked-${key}`, v);
    if (waitField(ticket, key)) setField(root, ticket, key, "");
  }
  setField(root, ticket, "parked", stamp);
}

/** Bring a parked ticket back: its card returns, and the time of the wait starts again. */
function unparkTicket(root, ticket) {
  const kept = parkedFields(root, ticket);
  for (const [key, v] of Object.entries(kept)) if (key !== "rechecked") setField(root, ticket, key, v);
  if (kept["waiting-on"]) setField(root, ticket, "waiting-since", new Date(attentionNow()).toISOString());
  dropFields(root, ticket, (key) => key === "parked" || key.startsWith("parked-"));
  return kept;
}

// ─────────────────────────────────────────── the default after days

// A question with a reason and a default takes its default after this time with no answer.
// `question-default-after: 3d` in .factory/config sets it (d, h or m; a plain number is days).
// off turns it off. A question with no default never takes one.
const QUESTION_DEFAULT_AFTER_MINUTES = 3 * 1440;

function questionDefaultAfterMinutes(root) {
  const raw = String(readConfig(root)["question-default-after"] ?? "").trim().toLowerCase();
  if (raw === "") return QUESTION_DEFAULT_AFTER_MINUTES;
  if (["off", "no", "false", "0"].includes(raw)) return 0;
  const m = raw.match(/^(\d+(?:\.\d+)?)\s*([dhm]?)$/);
  if (!m) return QUESTION_DEFAULT_AFTER_MINUTES;
  return Math.round(Number(m[1]) * { d: 1440, h: 60, m: 1, "": 1440 }[m[2]]);
}

/** "no answer in 3 days": the reason of a default that the long limit took. */
function noAnswerReason(minutes) {
  return `no answer in ${spanWords(minutes)}`;
}

const spanWords = (minutes) => {
  const [n, unit] = minutes % 1440 === 0 ? [minutes / 1440, "day"] : minutes % 60 === 0 ? [minutes / 60, "hour"] : [minutes, "minute"];
  return plural(n, unit);
};

// For money, no-undo and limit no answer means no: the agent does not do the thing. A yes-no
// card means no too (F128). For the other reasons the default stands. In each case the ticket
// stays held for the user.
const outcomeOf = (needs, yes = "") => (yes || SAFE_DEFAULT_REASONS.includes(needs) ? "no" : "default");

/** What the agent reads when it records a question with a reason and a default. */
function noAnswerLine(root, needs, dflt, yes = "") {
  const minutes = questionDefaultAfterMinutes(root);
  if (!minutes) return "with no answer the question waits for the user. Do other work now.";
  return outcomeOf(needs, yes) === "no"
    ? `With no answer for ${spanWords(minutes)} the answer is no: you do not do it. Do other work now.`
    : `With no answer for ${spanWords(minutes)} the default stands: ${dflt}. Do other work now.`;
}

/** What the agent reads when the long limit took the default of a question with a reason. */
function decidedMessage(d) {
  const why = d.reason.charAt(0).toUpperCase() + d.reason.slice(1);
  return d.outcome === "no"
    ? `${why}, so the answer is no. Do not do what the question asked about.${d.ticket ? ` ${d.ticket} is held for the user.` : ""}`
    : `${why}. The default stands: ${d.default}.${d.ticket ? ` ${d.ticket} is held for the user until the user answers.` : ""}`;
}

/** The decision of the long limit that holds a ticket for the user, or null. */
function heldDecision(root, ticket) {
  if (!ticket.owner || ticket.owner.toLowerCase() === AGENT_OWNER) return null;
  const found = readQuestions(root).questions.filter((q) => q.ticket === ticket.id && q.decided?.reason && !q.reversed);
  return found.length ? decidedEntry(found[found.length - 1]) : null;
}

// ─────────────────────────────────────────── the question page

const QUESTION_PAGE = `${HOME}/plans/questions.md`;
const QUESTION_REVIEW = `${HOME}/plans/questions.review.json`;
// F126 cards had these choices. No card shows them now, but an answer with these words from a
// page that was open before the change still applies.
const TAKE_DEFAULT = "Take the default";
const ANSWER_IN_BOX = "I answer in the box";
// F128: the 3 answers of a yes-no card, and the park of each card with a ticket.
const YES = "Yes";
const NO = "No";
const NOT_YET = "Not yet";
const NO_FALLBACK = "it does not occur";
// F129: a card older than this, and not checked again within it, gets one check before the page.
const STALE_CARD_DAYS = 7;

const optionLabel = (o) => String(o).split(" - ")[0].trim();
const noColon = (s) => String(s || "").replace(/:/g, " -").replace(/\s+/g, " ").trim();
const sameText = (a, b) => String(a || "").replace(/\s+/g, " ").trim().toLowerCase() === String(b || "").replace(/\s+/g, " ").trim().toLowerCase();

/** The topic of a card in plain words: the ticket title with no ticket id, or the first 6 words
 *  of the question. A colon ends the topic on the page, so the topic has none. */
const REASON_TOPIC = { money: "Money", access: "Access", "no-undo": "No undo", people: "Other people", direction: "Product direction", look: "The look", limit: "A limit", other: "Outside the 7 reasons" };
function cardHeader(title, question, needs) {
  const plain = noColon(String(title || "").replace(/\b[FBC]\d{3,}\b/g, " ")).replace(/^[\s-]+|[\s-]+$/g, "");
  if (plain) return plain;
  // A question with no ticket: its reason says more than the start of its own text.
  if (REASON_TOPIC[needs]) return REASON_TOPIC[needs];
  return noColon(String(question || "").split(/\s+/).slice(0, 6).join(" ")).replace(/[?.!,;-]+$/, "").trim();
}

// ─────────────────────────────────────────── F130: the plan that waits for review

const PLAN_HEADING = "Plan to review";
const BUILD_HEADING = "Questions from the build";

/** The question blocks of a markdown text as the review tool counts them: each :::question,
 *  :::question-multi and :::question-text line outside a code fence. */
function countQuestionBlocks(text) {
  let fence = "";
  let n = 0;
  for (const line of String(text || "").split(/\r?\n/)) {
    const f = line.match(/^\s*(`{3,}|~{3,})/);
    if (f) {
      if (!fence) fence = f[1][0];
      else if (f[1][0] === fence) fence = "";
      continue;
    }
    if (!fence && /^:::question(?:-multi|-text)?(?:[\s{]|$)/.test(line)) n++;
  }
  return n;
}

/** The real path of p. A file that does not exist yet gets the real path of its folder. */
const realOr = (p) => {
  try {
    return fs.realpathSync(p);
  } catch {
    try {
      return path.join(fs.realpathSync(path.dirname(p)), path.basename(p));
    } catch {
      return p;
    }
  }
};

/** A path relative to the project, with forward slashes, or the path itself when it is outside. */
function projectRel(root, p) {
  const rel = path.relative(realOr(root), realOr(p));
  return !rel || rel.startsWith("..") || path.isAbsolute(rel) ? p : rel.split(path.sep).join("/");
}

/** The plan that waits for review in this project, or null. A plan waits when
 *  .factory/state/review.json names a markdown plan that is not the question page, its process
 *  lives, and its review file does not exist yet. */
function waitingPlan(root) {
  let st;
  try {
    st = JSON.parse(fs.readFileSync(path.join(root, HOME, "state", "review.json"), "utf8"));
  } catch {
    return null;
  }
  const pid = Number(st?.pid);
  if (!Number.isInteger(pid) || pid <= 0 || !pidAlive(pid)) return null;
  const first = Array.isArray(st.pages) ? st.pages[0] : null;
  if (typeof first !== "string" || !/\.(?:md|markdown)$/i.test(first)) return null;
  const abs = path.resolve(root, first);
  if (realOr(abs) === realOr(path.join(root, QUESTION_PAGE))) return null;
  const reviewFile = typeof st.reviewFile === "string" && st.reviewFile ? path.resolve(root, st.reviewFile) : reviewFileFor(abs);
  if (fs.existsSync(reviewFile)) return null;
  let text;
  try {
    text = fs.readFileSync(abs, "utf8").replace(/\r\n?/g, "\n").replace(/\n+$/, "");
  } catch {
    return null;
  }
  const title = String(st.title || "").trim() || text.match(/^#\s+(.+)$/m)?.[1]?.trim() || path.basename(abs, path.extname(abs));
  return { title, file: projectRel(root, abs), reviewFile: projectRel(root, reviewFile), text, questions: countQuestionBlocks(text), startedAt: st.startedAt || null };
}

/** Each open wait: a card for each one with a reason, the old waits that have none, and the page
 *  order. F129: cards that share a blocker get one group card before them. F130: offset is the
 *  count of question blocks of a plan above the cards, so a card number is its number on the page. */
function questionCards(root, offset = 0) {
  const cards = [];
  const legacy = [];
  for (const t of readTickets(root)) {
    if (!OPEN_STATUSES.includes(t.status) || !t.waitingOn) continue;
    const { question, default: dflt } = splitDefault(t.waitingOn);
    // The session that asked: `asked-by:` from ticket wait. The stop hook compares it with its own.
    const base = { item: t.id, ticket: t.id, question, asked: t.waitingSince || null, session: t.askedBy || null };
    if (!t.needs) legacy.push({ ...base, on: t.waitingOn });
    else cards.push({ ...base, header: cardHeader(t.title, question, t.needs), needs: t.needs, default: dflt, context: t.context, tried: t.tried, options: t.options, yes: t.yes, recommend: t.recommend, why: t.why, blocker: t.blocker, rechecked: t.rechecked || null, status: t.status });
  }
  for (const q of readQuestions(root).questions) {
    if (!isOpen(q)) continue;
    const question = splitDefault(q.text).question;
    const base = { item: `Q${q.n}`, ticket: null, question, asked: q.at || null, session: q.session || null };
    if (!q.needs) legacy.push({ ...base, on: q.text });
    else cards.push({ ...base, header: cardHeader("", question, q.needs), needs: q.needs, default: questionDefault(q), context: q.context || "", tried: q.tried || "", options: Array.isArray(q.options) ? q.options : [], yes: q.yes || "", recommend: q.recommend || "", why: q.why || "", blocker: q.blocker || "", rechecked: q.rechecked || null });
  }
  cards.sort((a, b) => String(a.asked || "").localeCompare(String(b.asked || "")) || a.item.localeCompare(b.item));
  const byBlocker = new Map();
  for (const c of cards) if (c.blocker) byBlocker.set(c.blocker.toLowerCase(), [...(byBlocker.get(c.blocker.toLowerCase()) || []), c]);
  const order = [];
  const groups = [];
  const placed = new Set();
  for (const c of cards) {
    if (placed.has(c.item)) continue;
    const members = c.blocker ? byBlocker.get(c.blocker.toLowerCase()) : [];
    if (members.length < 2) {
      order.push(c);
      placed.add(c.item);
      continue;
    }
    const noun = members.every((m) => m.ticket) ? "tickets" : "questions";
    const g = { group: true, item: `G-${c.blocker}`, blocker: c.blocker, members: members.map((m) => m.item), header: noColon(c.blocker), question: `${members.length} ${noun} wait`, noun, titles: members.map((m) => m.header) };
    groups.push(g);
    order.push(g);
    for (const m of members) {
      order.push(m);
      placed.add(m.item);
    }
  }
  order.forEach((c, i) => (c.n = offset + i + 1));
  return { cards, legacy, groups, order };
}

/** The "Not yet" choice of a card: what it parks. */
const notYetOption = (card) => `${NOT_YET} - ${card.ticket ? "this ticket" : "this question"} is parked until you open it`;
const noText = (card) => card.default || NO_FALLBACK;

/** The kind of a card: yes (Yes, No, Not yet), choice (--option, plus Not yet with a ticket), or
 *  old (a card from before F128 with neither: the default as it is and Not yet, the choices that
 *  are safe to derive; with no default and no ticket, free text). The page has its own field for
 *  free text, so no card has a box option. */
const cardKind = (card) => (card.yes ? "yes" : card.options.length ? "choice" : "old");

/** The options of a card, and the one to recommend. Only --recommend puts a mark on a choice:
 *  the CLI recommends nothing by itself, and never Not yet. */
function cardOptions(card) {
  const kind = cardKind(card);
  if (kind === "yes") {
    const options = [`${YES} - ${card.yes}`, `${NO} - ${noText(card)}`, notYetOption(card)];
    return { options, recommended: card.recommend === "yes" ? options[0] : card.recommend === "no" ? options[1] : "" };
  }
  if (kind === "choice") {
    const options = [...card.options, ...(card.ticket ? [notYetOption(card)] : [])];
    const named = card.recommend ? card.options.find((o) => sameText(optionLabel(o), card.recommend)) : null;
    return { options, recommended: named || "" };
  }
  return { options: [...(card.default ? [card.default] : []), ...(card.ticket ? [notYetOption(card)] : [])], recommended: "" };
}

/** The choices of a group card. */
function groupOptions(g) {
  return [
    `${NOT_YET} for all - parks ${g.members.length} ${g.noun} and records ${noColon(g.blocker)} as not yet`,
    `${NO} for all - each card gets the answer no, and ${noColon(g.blocker)} is recorded as no`,
    "I answer them one by one below",
  ];
}

// The section of .factory/project.md that the question page shows under its title, and the
// guide line of the template, which is not about the project.
const ABOUT_HEADING = "About this project";
const ABOUT_GUIDE = "Two or three sentences: what the project is, who uses it, and what the agents work on now. The question page shows them.";
const ABOUT_MAX = 600;

/** The text of the section "## About this project" of .factory/project.md as one paragraph, at
 *  most 600 characters, cut at a sentence end. "" with no section or an empty one. */
function aboutProject(root) {
  let text;
  try {
    text = fs.readFileSync(path.join(root, PROJECT_RULES), "utf8");
  } catch {
    return "";
  }
  const range = sectionRange(text, ABOUT_HEADING);
  if (!range) return "";
  const body = text
    .slice(range.start, range.end)
    .replace(/^##[^\n]*\n?/, "")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .split(ABOUT_GUIDE)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
  if (body.length <= ABOUT_MAX) return body;
  const head = body.slice(0, ABOUT_MAX);
  const ends = [...head.matchAll(/[.!?](?=\s|$)/g)];
  if (ends.length) return head.slice(0, ends[ends.length - 1].index + 1);
  const space = head.lastIndexOf(" ");
  return `${space > 0 ? head.slice(0, space) : head}...`;
}

/** The page: a title, the count, and one block for each card. F130: with a plan that waits, the
 *  page starts with the plan as it is, then the cards under their own heading. Returns the text
 *  and the lines of the plan part (startLine, endLine), 1-based. */
function renderQuestionPage(root, order, plan = null) {
  const count = order.filter((c) => !c.group).length;
  const countLine = count === 1 ? "1 question waits for you." : `${count} questions wait for you.`;
  const about = aboutProject(root);
  const lines = [`# Questions for you - ${path.basename(root)}`, "", ...(about ? [about, ""] : [])];
  let part = null;
  if (plan) {
    lines.push(`# ${PLAN_HEADING}: ${plan.title}`, "");
    const body = plan.text.split("\n");
    part = { startLine: lines.length + 1, endLine: lines.length + body.length };
    lines.push(...body, "", `# ${BUILD_HEADING}`, "", count ? countLine : "No question from the build waits for you.", "");
  } else {
    lines.push(countLine, "");
  }
  for (const card of order) {
    if (card.group) {
      lines.push(":::question", `${card.header}: ${card.question}`, "", `The ${card.noun}: ${card.titles.join("; ")}.`, "", ...groupOptions(card).map((o) => `- [ ] ${o}`), "", ":::", "");
      continue;
    }
    const { options, recommended } = cardOptions(card);
    lines.push(options.length ? ":::question" : ":::question-text", `${card.header}: ${card.question}`, "");
    if (card.why) lines.push(`Outside the 7 reasons: ${card.why}`, "");
    if (card.context) lines.push(card.context, "");
    if (card.tried) lines.push(`Tried: ${card.tried}`, "");
    lines.push(`With no answer: ${card.yes ? `${NO} - ${noText(card)}` : card.default || "this waits until you answer."}`, "");
    if (options.length) lines.push(...options.map((o) => `- [ ] ${o}`), "");
    if (recommended) lines.push(`Recommended: ${recommended}`);
    lines.push(":::", "");
  }
  return { text: lines.join("\n"), part };
}

/** The cards older than 7 days that no agent checked within 7 days, each with its commands. */
function staleCards(cards) {
  const limit = attentionNow() - STALE_CARD_DAYS * 1440 * 60_000;
  const old = (at) => {
    const t = Date.parse(at || "");
    return !Number.isFinite(t) || t <= limit;
  };
  return cards
    .filter((c) => Number.isFinite(Date.parse(c.asked || "")) && old(c.asked) && old(c.rechecked))
    .map((c) => ({
      item: c.item,
      header: c.header,
      question: c.question,
      asked: c.asked,
      keep: c.ticket ? `${FACTORY} ticket recheck ${c.item} "<what you checked>"` : `${FACTORY} ask --recheck ${c.item.slice(1)} "<what you checked>"`,
      close: c.ticket ? `${FACTORY} ticket wait ${c.item} --clear` : `${FACTORY} ask --clear ${c.item.slice(1)}`,
    }));
}

/** Write the page and the map from each card to its wait. ready marks the page as the one
 *  thing left for the user; the stop hook sets it. A page with no card is never ready. */
function writeQuestionPage(root, { ready = false } = {}) {
  const plan = waitingPlan(root);
  const { cards, legacy, groups, order } = questionCards(root, plan ? plan.questions : 0);
  const file = path.join(root, QUESTION_PAGE);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const page = renderQuestionPage(root, order, plan);
  fs.writeFileSync(file, page.text);
  return withBoardLock(root, () => {
    const data = readQuestions(root);
    data.page = QUESTION_PAGE;
    // F130: the plan part of the page, so that apply sends its answers to the plan review file.
    data.planPart = plan ? { file: plan.file, title: plan.title, reviewFile: plan.reviewFile, startLine: page.part.startLine, endLine: page.part.endLine, questions: plan.questions, startedAt: plan.startedAt } : null;
    // The question text is in the map too: an answer applies only to the question it was given for.
    data.cards = order.map(({ n, item, header, question, group, blocker, members }) => (group ? { n, item, header, question, group: blocker, members } : { n, item, header, question }));
    if (!cards.length) {
      data.ready = false;
      data.readyAt = null;
    } else if (ready && !data.ready) {
      data.ready = true;
      data.readyAt = new Date(attentionNow()).toISOString();
    } else {
      data.ready = Boolean(data.ready);
      data.readyAt = data.ready ? data.readyAt || null : null;
    }
    writeQuestions(root, data);
    return { cards: order.filter((c) => !c.group), groups, legacy, ready: Boolean(data.ready), readyAt: data.readyAt || null, plan: plan ? planSummary(plan) : null };
  });
}

const planSummary = (plan) => ({ title: plan.title, file: plan.file, questions: plan.questions });

/** What status and the app read, with no write: the count, the page, the ready mark, the topics.
 *  F130: plan is the plan that waits for review and shows first on the page, or null. */
function questionStanding(root) {
  const { cards, legacy } = questionCards(root);
  const data = readQuestions(root);
  const ready = Boolean(data.ready) && cards.length > 0;
  const plan = waitingPlan(root);
  return { open: cards.length, page: QUESTION_PAGE, ready, readyAt: ready ? data.readyAt || null : null, topics: cards.map((c) => c.header), legacy: legacy.length, other: cards.filter((c) => c.needs === NEEDS_OTHER).length, plan: plan ? planSummary(plan) : null };
}

/** The parked tickets and questions: status --json lists them. */
function parkedList(root) {
  const tickets = readTickets(root)
    .filter((t) => OPEN_STATUSES.includes(t.status) && t.parked)
    .map((t) => ({ item: t.id, title: t.title, since: t.parked, question: splitDefault(t.parkedQuestion).question || null, blocker: t.parkedBlocker || null }));
  const questions = readQuestions(root)
    .questions.filter((q) => q.parked && !q.answer && !q.cleared)
    .map((q) => ({ item: `Q${q.n}`, title: cardHeader("", splitDefault(q.text).question, q.needs), since: q.parked, question: splitDefault(q.text).question, blocker: q.blocker || null }));
  return [...tickets, ...questions];
}

// ─────────────────────────────────────────── the answers

/** The answers of the feedback of a review: "### Q<n>. <header>: <question> (line N)", then
 *  "Answer: <text>", or "Answer:" and a list. */
function questionAnswers(feedback) {
  const found = [];
  let cur = null;
  const keep = () => {
    if (cur) found.push(cur);
    cur = null;
  };
  for (const line of String(feedback || "").split(/\r?\n/)) {
    const head = line.match(/^#{1,6}\s+Q(\d+)[.:]\s*(.+?)(?:\s*\(lines? [^)]*\))?\s*$/);
    if (head) {
      keep();
      cur = { n: Number(head[1]), title: head[2], parts: [], inAnswer: false };
      continue;
    }
    if (!cur) continue;
    if (/^#{1,6}\s/.test(line)) {
      keep();
      continue;
    }
    const a = line.match(/^Answer:\s*(.*)$/);
    if (a) {
      cur.inAnswer = true;
      if (a[1].trim()) cur.parts.push(a[1].trim());
      continue;
    }
    if (!cur.inAnswer) continue;
    const item = line.match(/^\s*[-*]\s+(.+)$/);
    if (item) cur.parts.push(item[1].trim());
    else if (line.trim() || cur.parts.length) cur.inAnswer = false;
  }
  keep();
  return found.map((c) => {
    const at = c.title.indexOf(": ");
    const parts = c.parts.map((p) => p.replace(/\s*\(your recommendation\)\s*$/i, "").replace(/^Other:\s*/i, "").trim()).filter(Boolean);
    return { n: c.n, header: at < 0 ? c.title.trim() : c.title.slice(0, at).trim(), question: at < 0 ? "" : c.title.slice(at + 2).trim(), parts };
  });
}

const picked = (p, option) => sameText(p, option) || sameText(p, optionLabel(option));

/** The answer of one card as the agent reads it: a picked option in full, the default in words.
 *  Returns { text, kind } or { why } when the answer cannot apply. kind is yes, no, park or
 *  answer: what the answer does to the board. */
function answerText(card, parts) {
  const { options } = cardOptions(card);
  const kind = cardKind(card);
  const notYet = options.find((o) => optionLabel(o) === NOT_YET);
  if (notYet && parts.some((p) => picked(p, notYet))) return { kind: "park", text: NOT_YET };
  const said = [];
  let effect = "answer";
  for (const p of parts) {
    if (sameText(p, ANSWER_IN_BOX)) continue;
    if (kind === "yes" && picked(p, options[0])) {
      said.push(`yes: ${card.yes}`);
      effect = "yes";
      continue;
    }
    if (kind === "yes" && picked(p, options[1])) {
      said.push(`no: ${noText(card)}`);
      effect = "no";
      continue;
    }
    if (sameText(p, TAKE_DEFAULT) || sameText(p, `${TAKE_DEFAULT} - ${card.default}`) || (kind === "old" && card.default && picked(p, card.default))) {
      if (!card.default) return { why: "this card has no default" };
      said.push(`the default: ${card.default}`);
      continue;
    }
    said.push(options.find((o) => picked(p, o)) || p);
  }
  return said.length ? { text: said.join("; "), kind: effect } : { why: "no answer" };
}

/** The open card that one answer of the feedback is for, or the reason why there is none. The
 *  card number of the page comes first: it wins when the map has the same topic and question.
 *  Text alone applies only when exactly one open card has that topic and question. */
function cardOfAnswer(a, cards, map, used) {
  const m = map.find((x) => x.n === a.n && !x.group);
  if (m && sameText(m.header, a.header) && (m.question === undefined || sameText(m.question, a.question))) {
    const card = cards.find((c) => c.item === m.item);
    if (!card) return { why: "no open question matches this card" };
    if (used.has(card.item)) return { why: "two answers are for the same card" };
    // The ticket was asked a new question after the page was written: the answer is not for it.
    if (!sameText(card.question, a.question)) return { why: "the question changed after the page was written" };
    return { card };
  }
  const same = cards.filter((c) => !used.has(c.item) && sameText(c.header, a.header) && sameText(c.question, a.question));
  if (same.length === 1) return { card: same[0] };
  if (same.length > 1) return { why: `${same.length} open cards have this topic and question, and the card number does not say which one: answer it on a new page` };
  return { why: "no open question matches this card" };
}

/** The group card that one answer is for, with what the answer does: park, no, or nothing. */
function groupOfAnswer(a, map) {
  const m = map.find((x) => x.n === a.n && x.group);
  if (!m || !sameText(m.header, a.header)) return null;
  const p = a.parts.find((x) => x.trim()) || "";
  const effect = /^not yet for all\b/i.test(p) ? "park" : /^no for all\b/i.test(p) ? "no" : null;
  return { blocker: m.group, members: Array.isArray(m.members) ? m.members : [], effect };
}

// ─────────────────────────────────────────── F130: the plan part of a review

/** A line label "(line 12)" or "(lines 12–14)", with each number moved by shift. */
const shiftLabel = (text, shift) =>
  text.replace(/\((lines?) (\d+)(?:(\s*[–-]\s*)(\d+))?\)/, (_, word, a, dash, b) => `(${word} ${Number(a) - shift}${b ? `${dash}${Number(b) - shift}` : ""})`);
const firstLine = (text) => {
  const m = String(text).match(/\(lines? (\d+)/);
  return m ? Number(m[1]) : null;
};

/** The part of the feedback of the question page that belongs to the plan above the cards, in the
 *  shape that the review tool writes for the plan alone: question numbers 1 to N of the plan and
 *  line numbers of the plan file. Answers go by question number, notes by line range. A note with
 *  no line (general feedback) goes to the plan: a card reads only its answer. Returns "" when the
 *  plan part has no answer and no note. */
function planFeedback(feedback, part) {
  const lines = String(feedback || "").replace(/\r\n?/g, "\n").split("\n");
  const shift = part.startLine - 1;
  const ofPlan = (n) => n !== null && n >= part.startLine && n <= part.endLine;
  const title = /^#\s/.test(lines[0] || "") ? lines[0] : "# File Feedback";
  const answers = [];
  const unanswered = [];
  const notes = [];
  let mode = "";
  let cur = null;
  const keep = () => {
    if (cur && cur.keep) (cur.kind === "answer" ? answers : notes).push(cur.lines);
    cur = null;
  };
  for (const line of lines) {
    if (/^##\s+Answers to your questions\s*$/.test(line)) {
      keep();
      mode = "answers";
      continue;
    }
    const note = line.match(/^##\s+(\d+)\.\s+(.*)$/);
    if (note) {
      keep();
      mode = "notes";
      const at = firstLine(note[2].split(/Feedback on|General feedback|Remove this/)[0]);
      cur = { kind: "note", keep: at === null || ofPlan(at), lines: [`## ${note[1]}. ${shiftLabel(note[2], shift)}`] };
      continue;
    }
    if (/^---\s*$/.test(line) || /^I've reviewed this /.test(line) || /^##\s/.test(line)) {
      keep();
      mode = /^---\s*$/.test(line) ? "end" : mode === "answers" && /^##\s/.test(line) ? "" : mode;
      continue;
    }
    if (mode === "answers") {
      const q = line.match(/^###\s+Q(\d+)[.:]\s+(.*)$/);
      if (q) {
        keep();
        cur = { kind: "answer", keep: Number(q[1]) <= part.questions, lines: [`### Q${q[1]}. ${shiftLabel(q[2], shift)}`] };
        continue;
      }
      if (/^###\s/.test(line)) {
        keep();
        mode = /^###\s+Unanswered\s*$/.test(line) ? "unanswered" : "answers";
        continue;
      }
      if (cur) cur.lines.push(line);
      continue;
    }
    if (mode === "unanswered") {
      const u = line.match(/^-\s+Q(\d+)[.:]\s+(.*)$/);
      if (u && Number(u[1]) <= part.questions) unanswered.push(`- Q${u[1]}. ${shiftLabel(u[2], shift)}`);
      else if (/^###\s/.test(line)) mode = "answers";
      continue;
    }
    if (mode === "notes" && cur) cur.lines.push(line);
  }
  keep();
  const said = (entry) => entry.some((l) => /^(?:Answer|Note)\b/.test(l));
  const real = answers.filter(said);
  if (!real.length && !notes.length) return "";
  const trim = (entry) => {
    const out = [...entry];
    while (out.length && !out[out.length - 1].trim()) out.pop();
    return out;
  };
  const out = [title, ""];
  if (answers.length) {
    const total = answers.length + unanswered.length;
    const answered = answers.filter((e) => e.some((l) => /^Answer\b/.test(l))).length;
    out.push("## Answers to your questions", "", `${answered} of ${plural(total, "question")} answered.`, "");
    for (const e of answers) out.push(...trim(e), "");
    if (unanswered.length) out.push("### Unanswered", ...unanswered, "");
  }
  if (notes.length) {
    out.push(`I've reviewed this file and have ${plural(notes.length, "piece")} of feedback:`, "");
    notes.forEach((e, i) => out.push(...trim(e).map((l, j) => (j === 0 ? l.replace(/^##\s+\d+\./, `## ${i + 1}.`) : l)), ""));
  }
  out.push("---", "");
  return out.join("\n");
}

/** Write the plan part of a review to the review file of the plan, so the waiting factory review
 *  ends and its agent reads the answers. Nothing is written when the plan part has no answer and
 *  no note, or when the plan has a review file already. */
function sendPlanPart(root, part, review) {
  const reviewFile = path.resolve(root, part.reviewFile);
  const base = { file: part.file, title: part.title, reviewFile: part.reviewFile };
  const feedback = planFeedback(review?.feedback, part);
  if (!feedback) return { ...base, written: false, why: "the plan part has no answer and no note" };
  if (fs.existsSync(reviewFile)) return { ...base, written: false, why: "the plan has a review file already" };
  const record = { version: 1, plan: part.file, title: part.title, decision: "annotated", feedback, at: new Date(Math.max(Date.now(), attentionNow())).toISOString() };
  fs.mkdirSync(path.dirname(reviewFile), { recursive: true });
  const temp = `${reviewFile}.${process.pid}.tmp`;
  fs.writeFileSync(temp, JSON.stringify(record, null, 2) + "\n");
  fs.renameSync(temp, reviewFile);
  return { ...base, written: true };
}

/** One review file applies one time: its time stamp and feedback make its key. */
const reviewKey = (review) => crypto.createHash("sha256").update(`${review?.at || ""}\n${review?.feedback || ""}`).digest("hex").slice(0, 16);

/** Append one line to a `## ` part of a ticket (by default Answers): the question stays with its answer. */
function addTicketAnswer(root, ticket, line, heading = "Answers") {
  const file = path.join(root, ticket.path);
  const text = fs.readFileSync(file, "utf8");
  const range = sectionRange(text, heading);
  const next = range
    ? text.slice(0, range.end).replace(/\s*$/, "\n") + line + "\n" + (range.end < text.length ? "\n" + text.slice(range.end) : "")
    : text.replace(/\s*$/, "\n") + `\n## ${heading}\n\n` + line + "\n";
  const temp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(temp, next);
  fs.renameSync(temp, file);
}

/** One entry in the changes feed for each answer, so a working agent reads it in factory changes. */
function recordAnswerChange(root, { item, question, answer, session }) {
  const data = readChanges(root);
  const entry = {
    id: `ANSWER-${item}`,
    kind: "answer",
    title: `Answer for ${item}`,
    behavior: `Answer for ${item}: ${answer}`,
    question,
    where: QUESTION_PAGE,
    status: "built",
    date: today(),
    reported: false,
    session: session || "",
  };
  data.entries = [entry, ...data.entries.filter((e) => String(e?.id || "").toUpperCase() !== entry.id)];
  writeChanges(root, data);
}

/** "No" on a ticket: the answer stays on the ticket. With no work started (todo or blocked, no
 *  commit) the ticket is cancelled, and each open ticket that it blocks is named. With work, the
 *  ticket stays, and next tells the agent one time to finish it without that step or cancel it.
 *  The caller holds the board lock. */
function sayNoToTicket(root, id, question, stamp) {
  const date = stamp.slice(0, 10);
  let t = findTicket(root, id);
  setField(root, t, "said-no", `${date} - ${question}`);
  t = findTicket(root, id);
  const started = !["todo", "blocked"].includes(t.status) || ticketCommits(root, t.id).length > 0;
  if (started) return { cancelled: false, dependents: [] };
  moveTicket(root, t, "cancelled", "", null);
  addTicketAnswer(root, findTicket(root, id), `- the user said no on ${date}: ${question}`, "Notes");
  const dependents = readTickets(root).filter((x) => OPEN_STATUSES.includes(x.status) && x.blockedBy.some((b) => b.toUpperCase() === id.toUpperCase())).map((x) => x.id);
  return { cancelled: true, dependents };
}

/** Apply the answers of a review of the question page. Yes and an answer close the wait. No
 *  closes it and cancels a ticket with no work. Not yet parks the ticket or question. A group
 *  answer applies to each member card with no own answer. A card with no answer stays open. */
function applyQuestionReview(root, review) {
  const decision = review?.decision || "annotated";
  const key = reviewKey(review);
  const before = readQuestions(root);
  const done = (Array.isArray(before.appliedReviews) ? before.appliedReviews : []).find((r) => r.key === key);
  if (done) {
    fail("already-applied", `this review file was applied at ${done.at}. It does not apply a second time. Nothing changed. For new answers, open a new page: ${FACTORY} questions --open`);
  }
  // F130: the answers of the plan above the cards go to the plan, not to a card.
  const part = before.planPart && typeof before.planPart === "object" && before.planPart.reviewFile ? before.planPart : null;
  const answers = decision === "dismissed" ? [] : questionAnswers(review?.feedback).filter((a) => !part || a.n > Number(part.questions || 0));
  const plan = part && decision !== "dismissed" ? sendPlanPart(root, part, review) : null;
  const { cards } = questionCards(root);
  const map = Array.isArray(before.cards) ? before.cards : [];
  const applied = [];
  const skipped = [];
  const used = new Set();
  const groupAnswers = [];
  for (const a of answers) {
    const g = groupOfAnswer(a, map);
    if (g) {
      if (g.effect) groupAnswers.push({ ...g, n: a.n });
      continue;
    }
    const { card, why } = cardOfAnswer(a, cards, map, used);
    if (!card) {
      skipped.push({ n: a.n, header: a.header, why });
      continue;
    }
    const said = answerText(card, a.parts);
    const text = said.text ? redact(root, oneLine(said.text.replace(/[\r\n]+/g, " "), "the answer")) : "";
    if (!text) {
      skipped.push({ n: a.n, header: a.header, item: card.item, why: said.why || "no answer" });
      continue;
    }
    used.add(card.item);
    applied.push({ n: a.n, item: card.item, ticket: card.ticket, header: card.header, question: card.question, answer: text, effect: said.kind, session: card.session });
  }
  // F129: a group answer applies to each member card that has no own answer.
  const people = [];
  for (const g of groupAnswers) {
    for (const item of g.members) {
      const card = cards.find((c) => c.item === item);
      if (!card || used.has(item)) continue;
      used.add(item);
      const answer = g.effect === "park" ? NOT_YET : `no: ${noText(card)}`;
      applied.push({ n: g.n, item, ticket: card.ticket, header: card.header, question: card.question, answer, effect: g.effect, session: card.session, group: g.blocker });
    }
    people.push({ name: g.blocker, state: g.effect === "park" ? "not yet" : "no", titles: cards.filter((c) => g.members.includes(c.item)).map((c) => c.header) });
  }
  const stamp = new Date(attentionNow()).toISOString();
  withBoardLock(root, () => {
    const data = readQuestions(root);
    for (const a of applied) {
      if (a.ticket) {
        const t = findTicket(root, a.ticket);
        if (!t || !t.waitingOn) continue;
        if (a.effect === "park") {
          parkTicket(root, t, stamp);
          a.parked = true;
          recordAttention(root, { event: "answered", kind: "wait", id: t.id, answer: NOT_YET });
          continue;
        }
        const dflt = splitDefault(t.waitingOn).default;
        setField(root, t, "answer", a.answer);
        setField(root, t, "answered", stamp);
        // The wait leaves with its fields, as on a move. The question stays in the Answers part.
        clearWait(root, t);
        addTicketAnswer(root, t, `- ${stamp.slice(0, 10)} ${a.question} - Answer: ${a.answer}`);
        recordAttention(root, { event: "answered", kind: "wait", id: t.id, answer: a.answer, usedDefault: tookDefault(a.answer.replace(/^(the default|no): /, ""), dflt) });
        if (a.effect === "no") Object.assign(a, sayNoToTicket(root, t.id, a.question, stamp));
      } else {
        const q = data.questions.find((x) => `Q${x.n}` === a.item);
        if (!q || !isOpen(q)) continue;
        delete q.blocksGoal;
        if (a.effect === "park") {
          q.parked = stamp;
          a.parked = true;
          recordAttention(root, { event: "answered", kind: "ask", id: a.item, asked: q.at, text: q.text, answer: NOT_YET });
          continue;
        }
        q.answer = a.answer;
        q.answeredAt = stamp;
        q.answeredOn = QUESTION_PAGE;
        recordAttention(root, { event: "answered", kind: "ask", id: a.item, asked: q.at, text: q.text, default: questionDefault(q), answer: a.answer, usedDefault: tookDefault(a.answer.replace(/^(the default|no): /, ""), questionDefault(q)) });
      }
      recordAnswerChange(root, { item: a.item, question: a.question, answer: a.cancelled ? `${a.answer} - the ticket is cancelled` : a.answer, session: a.session });
    }
    if (applied.length) {
      data.ready = false;
      data.readyAt = null;
    }
    // The record that this review file applied, so a second apply of it is refused. The last 50.
    if (decision !== "dismissed") data.appliedReviews = [...(Array.isArray(data.appliedReviews) ? data.appliedReviews : []), { key, at: stamp }].slice(-50);
    writeQuestions(root, data);
    for (const p of people) setPerson(root, p.name, "", p.state, p.titles.join(", "));
  });
  const page = writeQuestionPage(root);
  return { decision, applied, skipped, people: people.map(({ name, state }) => ({ name, state })), open: page.cards.length, page: QUESTION_PAGE, plan };
}

function appliedLine(a) {
  const head = `  ${a.item.padEnd(6)} ${a.header}: `;
  if (a.parked) return `${head}parked. ${a.ticket ? `${FACTORY} ticket unpark ${a.item}` : `${FACTORY} ask --unpark ${a.item.slice(1)}`} brings the card back.`;
  if (a.cancelled) {
    return `${head}${a.answer}. The ticket is cancelled.` + (a.dependents.length ? ` It blocks ${a.dependents.join(", ")}: cancel or change each one.` : "");
  }
  if (a.effect === "no" && a.ticket) return `${head}${a.answer}. The work is started: finish ${a.item} without that step, or cancel it: ${FACTORY} ticket move ${a.item} cancelled.`;
  return `${head}${a.answer}`;
}

function appliedOut(result) {
  const plan = result.plan;
  const lines = [
    ...(plan ? [plan.written ? `the plan "${plan.title}": its answers and notes are in ${plan.reviewFile}. The agent that waits for the plan reads them.` : `the plan "${plan.title}": nothing was sent - ${plan.why}.`] : []),
    result.applied.length ? `answers applied: ${result.applied.length}` : "no answer was applied",
    ...result.applied.map(appliedLine),
    ...(result.people.length ? result.people.map((p) => `  ${p.name} is recorded as ${p.state} in ${PROJECT_RULES}`) : []),
    ...(result.skipped.length ? [`not applied: ${result.skipped.length}`, ...result.skipped.map((s) => `  Q${s.n} ${s.header}: ${s.why}`)] : []),
    `${plural(result.open, "question")} still ${result.open === 1 ? "waits" : "wait"} on the page.`,
    ...(result.applied.length ? [`The working agent reads each answer in ${FACTORY} changes.`] : []),
  ];
  out({ status: "ok", command: "questions", ...result }, lines.join("\n"));
}

/** factory questions [--open | --apply [file] | --mark-ready] */
function cmdQuestions(root, positional, flags) {
  if (flags.apply) {
    const file = positional[0] ? path.resolve(positional[0]) : path.join(root, QUESTION_REVIEW);
    if (!fs.existsSync(file)) fail("no-such-file", `no review file at ${path.relative(root, file) || file}`, { command: `${FACTORY} questions --open` });
    let review;
    try {
      review = JSON.parse(fs.readFileSync(file, "utf8"));
    } catch {
      fail("bad-review", `${path.relative(root, file) || file} is not a review file: it is not JSON`);
    }
    return appliedOut(applyQuestionReview(root, review));
  }
  applyDefaultAfter(root);
  const page = writeQuestionPage(root, { ready: Boolean(flags["mark-ready"]) });
  if (flags.open) {
    if (!page.cards.length && !page.plan) return out({ status: "ok", command: "questions", open: 0, page: QUESTION_PAGE, plan: null }, "no question with a reason waits for the user, and no plan waits for review. The page is empty, so it does not open.");
    const title = flags.title !== undefined ? flags.title : `Questions for you - ${path.basename(root)}`;
    // The review file of the last round is applied. The review tool refuses to start when it
    // is there, so it moves to the state folder as the record of the last round.
    const last = path.join(root, QUESTION_REVIEW);
    if (fs.existsSync(last)) {
      fs.mkdirSync(path.join(root, HOME, "state"), { recursive: true });
      fs.renameSync(last, path.join(root, HOME, "state", "questions-last.review.json"));
    }
    // F130: with a plan on the page, .factory/state/review.json stays the record of the plan
    // review, so the app and status still see that the plan waits.
    return cmdReview([path.join(root, QUESTION_PAGE)], { ...flags, title }, (review) => appliedOut(applyQuestionReview(root, review)), { state: !page.plan });
  }
  const stale = staleCards(page.cards);
  const body = {
    status: "ok",
    command: "questions",
    open: page.cards.length,
    page: QUESTION_PAGE,
    ready: page.ready,
    readyAt: page.readyAt,
    cards: page.cards.map((c) => ({ n: c.n, item: c.item, header: c.header, question: c.question, needs: c.needs, asked: c.asked, session: c.session, ...(c.blocker ? { blocker: c.blocker } : {}) })),
    groups: page.groups.map((g) => ({ n: g.n, blocker: g.blocker, items: g.members })),
    legacy: page.legacy.map((w) => ({ item: w.item, on: w.on, asked: w.asked, session: w.session })),
    stale,
    plan: page.plan,
  };
  out(
    body,
    (page.plan ? `The plan "${page.plan.title}" waits for review. It is first on the page, with ${plural(page.plan.questions, "question")}.\n` : "") +
      `${page.cards.length === 1 ? "1 question waits" : `${page.cards.length} questions wait`} for the user on ${QUESTION_PAGE}` +
      page.cards.map((c) => `\n  ${String(c.n).padStart(2)}. ${c.header}: ${c.question}`).join("") +
      page.groups.map((g) => `\n  ${g.blocker} is the blocker of ${g.members.join(", ")}: one group card on the page.`).join("") +
      (page.legacy.length ? `\n${plural(page.legacy.length, "old question")} with no reason: ${page.legacy.map((w) => w.item).join(", ")}. Close each one with its default, or ask it again with --needs.` : "") +
      (stale.length ? `\n${plural(stale.length, "card")} older than ${STALE_CARD_DAYS} days. Check each one against the board and the memory:${stale.map((s) => `\n  ${s.item} ${s.header}: ${s.question}\n    keep: ${s.keep}\n    close: ${s.close}`).join("")}` : "") +
      (page.cards.length ? `\nDo all work that needs no answer first. Then show the page: ${FACTORY} questions --open` : ""),
  );
}

// ─────────────────────────────────────────── park, unpark, recheck

/** factory ticket unpark <id>: the card of a parked ticket comes back as it was. */
function cmdTicketUnpark(root, positional) {
  const [id] = positional;
  if (!id) fail("bad-args", `${FACTORY} ticket unpark <id>`, { command: "factory help ticket" });
  withBoardLock(root, () => {
    const ticket = findTicket(root, id);
    if (!ticket) fail("no-such-ticket", `no ticket with id ${id}`);
    if (!ticket.parked) fail("not-parked", `${ticket.id} is not parked`, { command: `${FACTORY} status` });
    const kept = unparkTicket(root, ticket);
    const question = kept["waiting-on"] || "";
    out(
      { status: "ok", command: "ticket unpark", item: ticket.id, waitingOn: question, path: ticket.path },
      question
        ? `${ticket.id} is back on the question page: ${question}\n  next skips only this ticket until the user answers`
        : `${ticket.id} is back in the queue`,
    );
  });
}

/** factory ticket recheck <id> "<what you checked>": an old card still holds. */
function cmdTicketRecheck(root, positional) {
  const [id, ...rest] = positional;
  const what = flat(rest.join(" "), "the check");
  if (!id || !what) fail("bad-args", `${FACTORY} ticket recheck <id> "<what you checked>"`, { command: "factory help ticket" });
  withBoardLock(root, () => {
    const ticket = findTicket(root, id);
    if (!ticket) fail("no-such-ticket", `no ticket with id ${id}`);
    if (!ticket.waitingOn) fail("not-waiting", `${ticket.id} has no open question`, { command: `${FACTORY} questions` });
    const stamp = new Date(attentionNow()).toISOString();
    setField(root, ticket, "rechecked", stamp);
    addTicketAnswer(root, ticket, `- ${stamp.slice(0, 10)} checked again: ${redact(root, what)}`, "Notes");
    out({ status: "ok", command: "ticket recheck", item: ticket.id, rechecked: stamp, path: ticket.path }, `${ticket.id} is checked again: the card stays on the page`);
  });
}

/** ask --unpark <n> and ask --recheck <n> "<what you checked>": the same for a question with no ticket. */
function cmdAskPark(root, positional, flags) {
  const which = flags.unpark !== undefined ? flags.unpark : flags.recheck;
  const n = Number(String(which).replace(/^q/i, ""));
  if (!Number.isInteger(n)) fail("bad-args", `name a question by its number: ${FACTORY} ask --list`);
  const what = flat(positional.join(" "), "the check");
  if (flags.recheck !== undefined && !what) fail("bad-args", `${FACTORY} ask --recheck ${n} "<what you checked>"`);
  return withBoardLock(root, () => {
    const data = readQuestions(root);
    const q = data.questions.find((x) => x.n === n);
    if (!q) fail("no-such-question", `no question Q${n}`, { command: `${FACTORY} ask --list` });
    const stamp = new Date(attentionNow()).toISOString();
    if (flags.unpark !== undefined) {
      if (!q.parked || q.answer || q.cleared) fail("not-parked", `Q${n} is not parked`);
      delete q.parked;
      q.at = stamp;
      writeQuestions(root, data);
      return out({ status: "ok", command: "ask", unparked: `Q${n}` }, `Q${n} is back on the question page: ${q.text}`);
    }
    if (!isOpen(q)) fail("already-answered", `Q${n} is not open`);
    q.rechecked = stamp;
    q.recheckNote = redact(root, what);
    writeQuestions(root, data);
    out({ status: "ok", command: "ask", rechecked: `Q${n}`, at: stamp }, `Q${n} is checked again: the card stays on the page`);
  });
}

/** What next says one time for each ticket with work where the user said no. mark records it. */
function saidNoNotices(root, { mark = false } = {}) {
  const found = readTickets(root).filter((t) => ["in-progress", "in-review", "todo"].includes(t.status) && t.saidNo && !t.saidNoTold);
  if (!found.length) return [];
  if (mark) {
    withBoardLock(root, () => {
      const stamp = new Date(attentionNow()).toISOString();
      for (const t of found) setField(root, findTicket(root, t.id) || t, "said-no-told", stamp);
    });
  }
  return found.map((t) => {
    const question = t.saidNo.replace(/^\d{4}-\d{2}-\d{2} - /, "");
    return { item: t.id, question, message: `The user said no to "${question}". Finish ${t.id} without that step, or cancel it: ${FACTORY} ticket move ${t.id} cancelled.` };
  });
}
