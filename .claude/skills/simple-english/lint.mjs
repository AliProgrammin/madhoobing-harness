#!/usr/bin/env node
// A count of the ASD-STE100 violations a regex can see: sentence length, contractions,
// banned modals, perfect tenses, "-ing" clauses, semicolons, Latin abbreviations, filler,
// trailing conditions, synonym rotation. With --reply it also counts two faults of a chat
// reply: a long reply with no answer in its first lines, and a new name with no explanation.
//
// The ceiling is deliberate and worth knowing. This is a regex pass, not a parser. It
// cannot see passive voice, it cannot check a part of speech, and it can miscount sentence
// bounds in unusual markdown. Two drafts run through the same version are comparable with
// each other. A count of zero is not a compliance verdict, and no tool can give one - the
// judgment pass in references/checklist.md is the other half.
//
// Ported to node from AminBlg/SimpleEnglish (MIT), so a project needs nothing but node.
//
//   node lint.mjs --type procedural README.md
//   cat draft.md | node lint.mjs --type descriptive -
//   node lint.mjs --json docs/*.md
//   node lint.mjs --reply --known "GitHub,AWS" reply.md
import fs from "node:fs";

const BANNED_MODALS = /\b(should|would|may|might|could)\b/gi;
const PERFECT = /\b(?:has|have|had)\s+been\b|\b(?:has|have)\s+\w+ed\b/gi;
const CONTRACTION = /\b\w+(?:n't|'ll|'re|'ve|'d)\b|\bit's\b|\byou're\b/gi;
const ING_CLAUSE =
  /,\s*(?:mak|allow|enabl|ensur|highlight|creat|provid|offer|help|reduc|improv|lead|caus|result)ing\b/gi;
const LATIN = /\b(?:e\.g\.|i\.e\.|etc\.?)(?=[\s,)]|$)/gi;
const FILLER =
  /\b(?:simply|seamlessly|effortlessly|robust|leverag\w*|utiliz\w*|comprehensive|powerful|blazingly|streamlin\w*|facilitat\w*|performant|plethora|myriad|delve|crucial|pivotal)\b/gi;
const TRAILING_COND = /\w[^.!?\n]{3,}\s\b(?:if|when)\b\s/i;
const LEADS_WITH_COND = /^(?:if|when)\b/i;
const ROTATION = [
  /\b(check|verify|confirm|validate|ensure)\w*\b/gi,
  /\b(config|configuration|settings)\b/gi,
];
const LIMITS = { procedural: 20, descriptive: 25 };

// A reply over this number of words must give its answer in the first lines.
const REPLY_BUDGET = 120;
// The first paragraph is an answer when it is short and does not only announce the text.
const ANSWER_WORDS = 40;
const PREAMBLE =
  /^(?:let me|let us|here is|here are|here's|below is|below are|i will|i'll|i am going to|first,? (?:i|let|some)|sure|certainly|of course|great|good question|thanks|thank you|to answer|before i|in this (?:reply|message|report)|this (?:reply|message|report)|summary|overview|background|context|as you asked|as requested|i looked|i checked|i read|i went|i did|i ran)\b/i;

// A name is a ticket or decision id (F012), a word of capital letters (CI), or a word with a
// capital letter that does not start a sentence (Forge). Each needs an explanation at its
// first use, unless the user used the name first: pass those with --known.
const NAME = /\b(?:[A-Z]\d{2,4}|[A-Z]{2,}[a-z]?|[A-Z][a-z]+(?:[A-Z][a-z]*)+|[A-Z][a-z]{2,}(?:-[a-z]+)?)\b/g;
// Words with a capital letter that each reader knows.
const PLAIN_NAMES = new Set(
  ("I OK ID URL UI PDF README CODESPAN Monday Tuesday Wednesday Thursday Friday Saturday Sunday January February March " +
    "April May June July August September October November December English").split(" "),
);
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Code, identifiers, commands and urls are never rewritten, so they are never measured
// either. A backticked span counts as one word toward a sentence limit. Headings are
// titles, not sentences.
function strip(text) {
  return text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`[^`\n]+`/g, " CODESPAN ")
    .replace(/^#+\s.*$/gm, " ")
    // A table row is a set of cells, not a sentence. Measuring one produces a 40-word
    // "sentence" out of a three-column table and buries the real findings.
    .replace(/^\s*\|.*$/gm, " ")
    .replace(/https?:\/\/\S+/g, " URL ");
}

// A list item and a paragraph are units of their own, like a table row: one with no full stop
// must not run on into the next and read as one long sentence.
function sentences(text) {
  return text
    .replace(/^\s*(?:[-*]|\d+\.)\s+/gm, "\u0000")
    .split(/(?<=[.!?:])\s+|\s*\u0000|\n\s*\n/)
    .map((s) => s.trim())
    .filter((s) => s.split(/\s+/).filter(Boolean).length >= 2);
}

function count(rx, text) {
  return (text.match(rx) || []).length;
}

/** 1 when a reply over the budget has no answer in its first lines: the first paragraph is a
 *  heading, a table, a list or code, it only announces what follows, or it is long itself. */
function noAnswerFirst(text) {
  const words = (t) => t.split(/\s+/).filter(Boolean).length;
  if (words(strip(text)) <= REPLY_BUDGET) return 0;
  const first = text.trim().split(/\n\s*\n/)[0].trim();
  if (/^(?:#|\||```|[-*] |\d+\. )/.test(first)) return 1;
  const plain = strip(first).trim();
  return !plain || PREAMBLE.test(plain) || words(plain) > ANSWER_WORDS ? 1 : 0;
}

/** The names a reply uses with no explanation at their first use, in the order of use. */
function unexplainedNames(body, sents, known) {
  const skip = new Set([...known].map((k) => k.toLowerCase()));
  const found = [];
  const seen = new Set();
  for (const sentence of sents) {
    for (const m of sentence.matchAll(NAME)) {
      const name = m[0];
      const id = /^[A-Z]\d{2,4}$/.test(name);
      const capitals = /^[A-Z]{2,}[a-z]?$/.test(name);
      // The first word of a sentence has a capital letter by grammar.
      if (m.index === 0 && !id && !capitals) continue;
      if (PLAIN_NAMES.has(name) || skip.has(name.toLowerCase()) || seen.has(name)) continue;
      seen.add(name);
      const n = escape(name);
      const explained = new RegExp(
        `\\b${n}(?:\\s*\\(|,\\s+(?:the|a|an|my|our|which|that)\\b|\\s+-\\s|:\\s|\\s+(?:is|means|stands for)\\b)|\\b(?:called|named)\\s+${n}\\b`,
      );
      if (!explained.test(body)) found.push(name);
    }
  }
  return found;
}

export function lint(text, type = "procedural", { reply = false, known = [] } = {}) {
  const body = strip(text);
  const sents = sentences(body);
  const limit = LIMITS[type] ?? LIMITS.procedural;
  const over = sents.filter((s) => s.split(/\s+/).filter(Boolean).length > limit);

  let rotation = 0;
  for (const rx of ROTATION) {
    const stems = new Set();
    for (const m of body.matchAll(rx)) stems.add(m[1].toLowerCase().replace(/s$/, ""));
    if (stems.size > 1) rotation += stems.size - 1;
  }

  const counts = {
    sentence_over_limit: over.length,
    contraction: count(CONTRACTION, body),
    banned_modal: count(BANNED_MODALS, body),
    perfect_tense: count(PERFECT, body),
    ing_clause: count(ING_CLAUSE, body),
    semicolon: (body.match(/;/g) || []).length,
    latin_abbrev: count(LATIN, body),
    filler: count(FILLER, body),
    trailing_condition: sents.filter((s) => TRAILING_COND.test(s) && !LEADS_WITH_COND.test(s)).length,
    synonym_rotation: rotation,
  };
  const names = reply ? unexplainedNames(body, sents, known) : [];
  if (reply) {
    counts.no_answer_first = noAnswerFirst(text);
    counts.unexplained_name = names.length;
  }
  const words = Math.max(1, body.split(/\s+/).filter(Boolean).length);
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  return {
    type,
    words,
    sentences: sents.length,
    limit,
    counts,
    total,
    per_1000_words: Math.round((total / words) * 1000 * 10) / 10,
    ...(reply ? { names } : {}),
    longest: over
      .sort((a, b) => b.split(/\s+/).length - a.split(/\s+/).length)
      .slice(0, 5)
      .map((s) => ({ words: s.split(/\s+/).filter(Boolean).length, text: s.slice(0, 120) })),
  };
}

const argv = process.argv.slice(2);
if (argv.length) {
  let type = "procedural";
  let json = false;
  let reply = false;
  let known = [];
  const files = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--type") type = argv[++i];
    else if (argv[i] === "--json") json = true;
    else if (argv[i] === "--reply") reply = true;
    else if (argv[i] === "--known") known = String(argv[++i] || "").split(",").map((k) => k.trim()).filter(Boolean);
    else files.push(argv[i]);
  }
  if (!LIMITS[type]) {
    process.stderr.write(`--type must be procedural or descriptive\n`);
    process.exit(2);
  }
  if (!files.length) files.push("-");

  let worst = 0;
  for (const file of files) {
    const text = file === "-" ? fs.readFileSync(0, "utf8") : fs.readFileSync(file, "utf8");
    const r = lint(text, type, { reply, known });
    worst = Math.max(worst, r.total);
    if (json) {
      process.stdout.write(JSON.stringify({ file, ...r }) + "\n");
      continue;
    }
    process.stdout.write(`${file}  ${r.words} words, ${r.sentences} sentences, ${type} (limit ${r.limit})\n`);
    const hits = Object.entries(r.counts).filter(([, n]) => n > 0);
    if (!hits.length) {
      process.stdout.write("  nothing the regexes can see - do the judgment pass in references/checklist.md\n");
      continue;
    }
    for (const [k, n] of hits.sort((a, b) => b[1] - a[1])) {
      process.stdout.write(`  ${String(n).padStart(4)}  ${k.replace(/_/g, " ")}\n`);
    }
    process.stdout.write(`  ${String(r.total).padStart(4)}  total (${r.per_1000_words} per 1000 words)\n`);
    for (const s of r.longest) process.stdout.write(`\n  ${s.words} words: ${s.text}\n`);
    if (r.names?.length) process.stdout.write(`\n  names with no explanation: ${r.names.join(", ")}\n`);
  }
  // A non-zero count is a report, not a build failure: the fix is a rewrite, and this
  // measures the mechanical subset only. The exit code says whether it found anything.
  process.exit(worst > 0 ? 1 : 0);
}
