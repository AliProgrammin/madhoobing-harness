#!/usr/bin/env node
// A count of the ASD-STE100 violations a regex can see: sentence length, contractions,
// banned modals, perfect tenses, "-ing" clauses, semicolons, Latin abbreviations, filler,
// trailing conditions, synonym rotation.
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

export function lint(text, type = "procedural") {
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
  const files = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--type") type = argv[++i];
    else if (argv[i] === "--json") json = true;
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
    const r = lint(text, type);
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
  }
  // A non-zero count is a report, not a build failure: the fix is a rewrite, and this
  // measures the mechanical subset only. The exit code says whether it found anything.
  process.exit(worst > 0 ? 1 : 0);
}
