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

