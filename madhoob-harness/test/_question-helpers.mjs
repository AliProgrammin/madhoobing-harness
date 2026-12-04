// F128 design change: each card headline starts with its reference, "[k7f3] <topic>: <question>",
// and the review tool sends the headline back with each answer. A test writes an answer as the
// user would after reading the page: these helpers put the reference of the card on the page in
// front of the topic.
import fs from "node:fs";
import path from "node:path";

export const pageMap = (dir) => JSON.parse(fs.readFileSync(path.join(dir, ".factory/state/questions.json"), "utf8")).cards || [];
const plain = (header) => String(header).replace(/^\[[a-z0-9]{4,12}\]\s*/, "");

/** The card of the page with this topic and question; the one at number n when two share them. */
export function cardOn(dir, header, question, n = null) {
  const same = pageMap(dir).filter((c) => plain(c.header) === header && (question === undefined || c.question === question));
  return n === null ? same[0] || null : same.find((c) => c.n === n) || null;
}

/** The answer heading of the card of one item, as the review tool writes it. */
export function headOf(dir, item, line = 5) {
  const c = pageMap(dir).find((x) => x.item === item);
  return `### Q${c.n}. ${c.header}: ${c.question} (line ${line})`;
}

/** Each "### Q<n>. <topic>: <question> (line N)" of a feedback gets the reference of its card. */
export function withRefs(dir, feedback) {
  return String(feedback).replace(/^(#{3}\s+Q(\d+)\.\s+)(.+?): (.+?)(\s+\(lines? [^)]*\))\s*$/gm, (m, lead, n, header, question, line) => {
    if (/^\[[a-z0-9]{4,12}\]/.test(header)) return m;
    const c = cardOn(dir, header, question, Number(n));
    return c ? `${lead}${c.header}: ${question}${line}` : m;
  });
}
