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

/** The gate of ask and ticket wait: a reason from NEEDS_REASONS, 0 to 4 options, and for money,
 *  no-undo and limit a default that is the safe path. It refuses, or returns { needs, options }. */
function needsGate(flags, dflt, command) {
  const needs = String(flags.needs || "").trim().toLowerCase();
  if (!NEEDS_NAMES.includes(needs)) {
    const list = NEEDS_REASONS.map(([name, means]) => `  ${name.padEnd(10)} ${means}`).join("\n");
    fail(
      "needs-reason",
      `${needs ? `"${flags.needs}" is not a reason` : "this question names no reason"}. Ask the user only for one of these 7 reasons, with --needs <reason>:\n${list}\n${decideYourself()}`,
      { command: `${command} --needs <reason>`, reasons: NEEDS_REASONS.map(([name, means]) => ({ name, means })) },
    );
  }
  const options = (Array.isArray(flags.option) ? flags.option : []).map((o) => oneLine(String(o), "an option").replace(/\s+/g, " ").trim()).filter(Boolean);
  if (options.length > 4) fail("bad-args", `give 0 to 4 options, not ${options.length}`);
  for (const o of options) {
    if (o.includes("|")) fail("bad-args", `an option cannot contain "|": ${o}`);
    if (!optionLabel(o)) fail("bad-args", `an option starts with its label: --option "<label> - <detail>"`);
  }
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
  return { needs, options };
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

// For money, no-undo and limit no answer means no: the agent does not do the thing. For the
// other reasons the default stands. In both cases the ticket stays held for the user.
const outcomeOf = (needs) => (SAFE_DEFAULT_REASONS.includes(needs) ? "no" : "default");

/** What the agent reads when it records a question with a reason and a default. */
function noAnswerLine(root, needs, dflt) {
  const minutes = questionDefaultAfterMinutes(root);
  if (!minutes) return "with no answer the question waits for the user. Do other work now.";
  return outcomeOf(needs) === "no"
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
const TAKE_DEFAULT = "Take the default";
const ANSWER_IN_BOX = "I answer in the box";

const optionLabel = (o) => String(o).split(" - ")[0].trim();
const noColon = (s) => String(s || "").replace(/:/g, " -").replace(/\s+/g, " ").trim();
const sameText = (a, b) => String(a || "").replace(/\s+/g, " ").trim().toLowerCase() === String(b || "").replace(/\s+/g, " ").trim().toLowerCase();

/** The topic of a card in plain words: the ticket title with no ticket id, or the first 6 words
 *  of the question. A colon ends the topic on the page, so the topic has none. */
const REASON_TOPIC = { money: "Money", access: "Access", "no-undo": "No undo", people: "Other people", direction: "Product direction", look: "The look", limit: "A limit" };
function cardHeader(title, question, needs) {
  const plain = noColon(String(title || "").replace(/\b[FBC]\d{3,}\b/g, " ")).replace(/^[\s-]+|[\s-]+$/g, "");
  if (plain) return plain;
  // A question with no ticket: its reason says more than the start of its own text.
  if (REASON_TOPIC[needs]) return REASON_TOPIC[needs];
  return noColon(String(question || "").split(/\s+/).slice(0, 6).join(" ")).replace(/[?.!,;-]+$/, "").trim();
}

/** Each open wait: a card for each one with a reason, and the old waits that have none. */
function questionCards(root) {
  const cards = [];
  const legacy = [];
  for (const t of readTickets(root)) {
    if (!OPEN_STATUSES.includes(t.status) || !t.waitingOn) continue;
    const { question, default: dflt } = splitDefault(t.waitingOn);
    // The session that asked: `asked-by:` from ticket wait. The stop hook compares it with its own.
    const base = { item: t.id, ticket: t.id, question, asked: t.waitingSince || null, session: t.askedBy || null };
    if (!t.needs) legacy.push({ ...base, on: t.waitingOn });
    else cards.push({ ...base, header: cardHeader(t.title, question, t.needs), needs: t.needs, default: dflt, context: t.context, tried: t.tried, options: t.options });
  }
  for (const q of readQuestions(root).questions) {
    if (!isOpen(q)) continue;
    const question = splitDefault(q.text).question;
    const base = { item: `Q${q.n}`, ticket: null, question, asked: q.at || null, session: q.session || null };
    if (!q.needs) legacy.push({ ...base, on: q.text });
    else cards.push({ ...base, header: cardHeader("", question, q.needs), needs: q.needs, default: questionDefault(q), context: q.context || "", tried: q.tried || "", options: Array.isArray(q.options) ? q.options : [] });
  }
  cards.sort((a, b) => String(a.asked || "").localeCompare(String(b.asked || "")) || a.item.localeCompare(b.item));
  cards.forEach((c, i) => (c.n = i + 1));
  return { cards, legacy };
}

/** The options of a card, and the one to recommend: the default, when the card has one. */
function cardOptions(card) {
  if (!card.options.length) {
    return card.default ? { options: [`${TAKE_DEFAULT} - ${card.default}`, ANSWER_IN_BOX], recommended: `${TAKE_DEFAULT} - ${card.default}` } : { options: [], recommended: "" };
  }
  const hit = card.default ? card.options.find((o) => sameText(optionLabel(o), card.default) || sameText(o, card.default)) : null;
  return { options: card.options, recommended: hit || "" };
}

/** The page: a title, the count, and one block for each card. A card with no option and no
 *  default is a free text card. */
function renderQuestionPage(root, cards) {
  const lines = [`# Questions for you - ${path.basename(root)}`, "", cards.length === 1 ? "1 question waits for you." : `${cards.length} questions wait for you.`, ""];
  for (const card of cards) {
    const { options, recommended } = cardOptions(card);
    lines.push(options.length ? ":::question" : ":::question-text", `${card.header}: ${card.question}`, "");
    if (card.context) lines.push(card.context, "");
    if (card.tried) lines.push(`Tried: ${card.tried}`, "");
    lines.push(`With no answer: ${card.default || "this waits until you answer."}`, "");
    if (options.length) lines.push(...options.map((o) => `- [ ] ${o}`), "");
    if (recommended) lines.push(`Recommended: ${recommended}`);
    lines.push(":::", "");
  }
  return lines.join("\n");
}

/** Write the page and the map from each card to its wait. ready marks the page as the one
 *  thing left for the user; the stop hook sets it. A page with no card is never ready. */
function writeQuestionPage(root, { ready = false } = {}) {
  const { cards, legacy } = questionCards(root);
  const file = path.join(root, QUESTION_PAGE);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, renderQuestionPage(root, cards));
  return withBoardLock(root, () => {
    const data = readQuestions(root);
    data.page = QUESTION_PAGE;
    // The question text is in the map too: an answer applies only to the question it was given for.
    data.cards = cards.map(({ n, item, header, question }) => ({ n, item, header, question }));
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
    return { cards, legacy, ready: Boolean(data.ready), readyAt: data.readyAt || null };
  });
}

/** What status and the app read, with no write: the count, the page, the ready mark, the topics. */
function questionStanding(root) {
  const { cards, legacy } = questionCards(root);
  const data = readQuestions(root);
  const ready = Boolean(data.ready) && cards.length > 0;
  return { open: cards.length, page: QUESTION_PAGE, ready, readyAt: ready ? data.readyAt || null : null, topics: cards.map((c) => c.header), legacy: legacy.length };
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

/** The answer of one card as the agent reads it: a picked option in full, the default in words.
 *  Returns { text } or { why } when the answer cannot apply. */
function answerText(card, parts) {
  const { options } = cardOptions(card);
  const said = [];
  for (const p of parts) {
    if (sameText(p, ANSWER_IN_BOX)) continue;
    if (sameText(p, TAKE_DEFAULT) || sameText(p, `${TAKE_DEFAULT} - ${card.default}`)) {
      if (!card.default) return { why: "this card has no default" };
      said.push(`the default: ${card.default}`);
      continue;
    }
    said.push(options.find((o) => sameText(optionLabel(o), p) || sameText(o, p)) || p);
  }
  return said.length ? { text: said.join("; ") } : { why: "no answer" };
}

/** The open card that one answer of the feedback is for, or the reason why there is none. The
 *  card number of the page comes first: it wins when the map has the same topic and question.
 *  Text alone applies only when exactly one open card has that topic and question. */
function cardOfAnswer(a, cards, map, used) {
  const m = map.find((x) => x.n === a.n);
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

/** One review file applies one time: its time stamp and feedback make its key. */
const reviewKey = (review) => crypto.createHash("sha256").update(`${review?.at || ""}\n${review?.feedback || ""}`).digest("hex").slice(0, 16);

/** Append one line to the `## Answers` part of a ticket: the question stays with its answer. */
function addTicketAnswer(root, ticket, line) {
  const file = path.join(root, ticket.path);
  const text = fs.readFileSync(file, "utf8");
  const range = sectionRange(text, "Answers");
  const next = range
    ? text.slice(0, range.end).replace(/\s*$/, "\n") + line + "\n" + (range.end < text.length ? "\n" + text.slice(range.end) : "")
    : text.replace(/\s*$/, "\n") + "\n## Answers\n\n" + line + "\n";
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

/** Apply the answers of a review of the question page. Each answered card closes its wait and
 *  writes the answer on its ticket or question record. A card with no answer stays open. */
function applyQuestionReview(root, review) {
  const decision = review?.decision || "annotated";
  const key = reviewKey(review);
  const before = readQuestions(root);
  const done = (Array.isArray(before.appliedReviews) ? before.appliedReviews : []).find((r) => r.key === key);
  if (done) {
    fail("already-applied", `this review file was applied at ${done.at}. It does not apply a second time. Nothing changed. For new answers, open a new page: ${FACTORY} questions --open`);
  }
  const answers = decision === "dismissed" ? [] : questionAnswers(review?.feedback);
  const { cards } = questionCards(root);
  const map = Array.isArray(before.cards) ? before.cards : [];
  const applied = [];
  const skipped = [];
  const used = new Set();
  for (const a of answers) {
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
    applied.push({ n: a.n, item: card.item, ticket: card.ticket, header: card.header, question: card.question, answer: text, session: card.session });
  }
  const stamp = new Date(attentionNow()).toISOString();
  withBoardLock(root, () => {
    const data = readQuestions(root);
    for (const a of applied) {
      if (a.ticket) {
        const t = findTicket(root, a.ticket);
        if (!t || !t.waitingOn) continue;
        const dflt = splitDefault(t.waitingOn).default;
        setField(root, t, "answer", a.answer);
        setField(root, t, "answered", stamp);
        // The wait leaves with its fields, as on a move. The question stays in the Answers part.
        const fields = { tried: t.tried, context: t.context, undo: t.undo, "waiting-since": t.waitingSince, needs: t.needs, options: t.options.length, "asked-by": t.askedBy };
        setField(root, t, "waiting-on", "");
        for (const [key, has] of Object.entries(fields)) if (has) setField(root, t, key, "");
        addTicketAnswer(root, t, `- ${stamp.slice(0, 10)} ${a.question} - Answer: ${a.answer}`);
        recordAttention(root, { event: "answered", kind: "wait", id: t.id, answer: a.answer, usedDefault: tookDefault(a.answer.replace(/^the default: /, ""), dflt) });
      } else {
        const q = data.questions.find((x) => `Q${x.n}` === a.item);
        if (!q || !isOpen(q)) continue;
        q.answer = a.answer;
        q.answeredAt = stamp;
        q.answeredOn = QUESTION_PAGE;
        delete q.blocksGoal;
        recordAttention(root, { event: "answered", kind: "ask", id: a.item, asked: q.at, text: q.text, default: questionDefault(q), answer: a.answer, usedDefault: tookDefault(a.answer.replace(/^the default: /, ""), questionDefault(q)) });
      }
      recordAnswerChange(root, { item: a.item, question: a.question, answer: a.answer, session: a.session });
    }
    if (applied.length) {
      data.ready = false;
      data.readyAt = null;
    }
    // The record that this review file applied, so a second apply of it is refused. The last 50.
    if (decision !== "dismissed") data.appliedReviews = [...(Array.isArray(data.appliedReviews) ? data.appliedReviews : []), { key, at: stamp }].slice(-50);
    writeQuestions(root, data);
  });
  const page = writeQuestionPage(root);
  return { decision, applied, skipped, open: page.cards.length, page: QUESTION_PAGE };
}

function appliedOut(result) {
  const lines = [
    result.applied.length ? `answers applied: ${result.applied.length}` : "no answer was applied",
    ...result.applied.map((a) => `  ${a.item.padEnd(6)} ${a.header}: ${a.answer}`),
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
    if (!page.cards.length) return out({ status: "ok", command: "questions", open: 0, page: QUESTION_PAGE }, "no question with a reason waits for the user. The page is empty, so it does not open.");
    const title = flags.title !== undefined ? flags.title : `Questions for you - ${path.basename(root)}`;
    // The review file of the last round is applied. The review tool refuses to start when it
    // is there, so it moves to the state folder as the record of the last round.
    const last = path.join(root, QUESTION_REVIEW);
    if (fs.existsSync(last)) {
      fs.mkdirSync(path.join(root, HOME, "state"), { recursive: true });
      fs.renameSync(last, path.join(root, HOME, "state", "questions-last.review.json"));
    }
    return cmdReview([path.join(root, QUESTION_PAGE)], { ...flags, title }, (review) => appliedOut(applyQuestionReview(root, review)));
  }
  const body = {
    status: "ok",
    command: "questions",
    open: page.cards.length,
    page: QUESTION_PAGE,
    ready: page.ready,
    readyAt: page.readyAt,
    cards: page.cards.map((c) => ({ n: c.n, item: c.item, header: c.header, question: c.question, needs: c.needs, asked: c.asked, session: c.session })),
    legacy: page.legacy.map((w) => ({ item: w.item, on: w.on, asked: w.asked, session: w.session })),
  };
  out(
    body,
    `${page.cards.length === 1 ? "1 question waits" : `${page.cards.length} questions wait`} for the user on ${QUESTION_PAGE}` +
      page.cards.map((c) => `\n  ${String(c.n).padStart(2)}. ${c.header}: ${c.question}`).join("") +
      (page.legacy.length ? `\n${plural(page.legacy.length, "old question")} with no reason: ${page.legacy.map((w) => w.item).join(", ")}. Close each one with its default, or ask it again with --needs.` : "") +
      (page.cards.length ? `\nDo all work that needs no answer first. Then show the page: ${FACTORY} questions --open` : ""),
  );
}
