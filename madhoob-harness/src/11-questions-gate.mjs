// ─────────────────────────────────────────── questions: the gate of ask and ticket wait (F126, F152)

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
function needsGate(flags, dflt, command, question = "") {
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
  if (needs === NEEDS_OTHER && why.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length < 3) {
    fail("needs-why", `--why needs 3 words or more: say why none of the 7 reasons fits. "${why}" does not say it.`, { command: `${command} --needs other --why "<why none of the 7 fits>"` });
  }
  const options = (Array.isArray(flags.option) ? flags.option : []).map((o) => flat(o, "an option")).filter(Boolean);
  if (options.length > 4) fail("bad-args", `give 0 to 4 options, not ${options.length}`);
  for (const o of options) {
    if (o.includes("|")) fail("bad-args", `an option cannot contain "|": ${o}`);
    if (!optionLabel(o)) fail("bad-args", `an option starts with its label: --option "<label> - <detail>"`);
    if (buttonLabel(o)) {
      fail(
        "bad-args",
        `an option cannot have the label "${optionLabel(o)}". The CLI adds "${NOT_YET}" to each card itself, and "${TAKE_DEFAULT}" and "${ANSWER_IN_BOX}" are no real choice. Write a choice that says what occurs: --option "<label> - <what it means and what it costs>"`,
      );
    }
  }
  if (flags.yes === true) fail("bad-args", `--yes needs the text of what occurs on yes: --yes "<what occurs>"`);
  const yes = flags.yes ? flat(flags.yes, "the yes text") : "";
  if (yes && options.length) fail("bad-args", "give --yes for a yes-no card, or --option for a choice card, not both");
  if (SAFE_DEFAULT_REASONS.includes(needs) && dflt) {
    const hit = unsafeDefault(dflt);
    if (hit) {
      fail(
        "unsafe-default",
        `the default is refused: "${hit.word}" names ${hit.topic}. The default is what you do while a ${needs} card waits for the user, so the default must be the safe path. ` +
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
    // F152: --recommend "<label> - <why>". The label names the choice; the why goes on the card.
    const label = optionLabel(asked);
    const because = recommendWhy(asked);
    if (yes) {
      if (!["yes", "no"].includes(label.toLowerCase())) fail("bad-args", `--recommend on a yes-no card is yes or no, not "${asked}"`);
      recommend = [label.toLowerCase(), because].filter(Boolean).join(" - ");
    } else if (options.length) {
      const hit = options.find((o) => sameText(optionLabel(o), label) || sameText(o, asked));
      if (!hit) fail("bad-args", `--recommend names no option: "${asked}". Give the label of one --option, then " - " and why.`);
      recommend = [optionLabel(hit), sameText(hit, asked) ? "" : because].filter(Boolean).join(" - ");
    }
  }
  cardQualityGate(flags, question, recommend, command);
  return { needs, options, yes, recommend, why };
}

// F152: a card is a real question with real context and the agent's own recommendation. The user
// reads only the card, so the card must hold what the user needs to decide.
const QUESTION_MAX_WORDS = 35;
const CONTEXT_MIN_WORDS = 12;
const RECOMMEND_WHY_MIN_WORDS = 4;
const wordCount = (s) => String(s || "").split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
/** The why of a recommendation: the text after the first " - ", or "". */
const recommendWhy = (r) => String(r || "").split(" - ").slice(1).join(" - ").trim();

function cardQualityGate(flags, question, recommend, command) {
  const words = wordCount(question);
  if (question && words > QUESTION_MAX_WORDS) {
    fail(
      "question-too-long",
      `the question has ${words} words. Ask one short question of ${QUESTION_MAX_WORDS} words at most, so that the user sees the decision at once. Put the background in --context and the steps in each --option.`,
      { command },
    );
  }
  const context = flat(flags.context, "the context");
  if (wordCount(context) < CONTEXT_MIN_WORDS) {
    fail(
      "needs-context",
      `--context needs ${CONTEXT_MIN_WORDS} words or more. The user reads only the card: say what the work is, why it matters, and what changes for the user with each answer. Use plain words and no ticket id.`,
      { command: `${command} --context "<what the work is, why it matters, and what changes for the user>"` },
    );
  }
  if (!recommend || wordCount(recommendWhy(recommend)) < RECOMMEND_WHY_MIN_WORDS) {
    fail(
      "needs-recommendation",
      `give your recommendation and why: --recommend "<label> - <why you recommend it, ${RECOMMEND_WHY_MIN_WORDS} words or more>". You know the work, so say what you would pick and the reason. The user can still pick another choice.`,
      { command: `${command} --recommend "<label> - <why>"` },
    );
  }
}
