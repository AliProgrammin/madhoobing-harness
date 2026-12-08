import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const root = new URL('../../', import.meta.url)
const read = (p) => readFileSync(new URL(p, root), 'utf8')
const basic = 'madhoob-harness/templates/basic/'

test('approved work has a fast path without losing authority or checks', () => {
  const agreement = read(basic + 'AGENTS.md')
  assert.match(agreement, /Do not repeat settled research, the mock or approval/)
  assert.match(agreement, /Start the clear part of a request at once\. Only the unclear part waits for an answer/)
  assert.match(agreement, /A mock is local and easy to undo\. Build it at once, without approval/)
  assert.match(agreement, /does not waive safety, tests or independent verification/)
  assert.match(agreement, /Credentials grant access\. They do not grant scope/)
  assert.match(agreement, /tenant isolation, payments, destructive data work/)
  assert.match(agreement, /Do not take a ticket that a person owns or that a live session holds/)
  assert.match(agreement, /required outcome that still fails must be reported as incomplete/)
})

test('grilling skill keeps design-tree rounds and sub-agent fact lookup, and a round is a plan of question blocks', () => {
  const grilling = read(basic + '.claude/skills/grilling/SKILL.md')
  // Release 70: the harness owns this file. The chat format of the upstream skill is gone.
  assert.match(grilling, /A round is a plan file, never a chat message/)
  assert.match(grilling, /^:::question$/m)
  assert.match(grilling, /^Recommended: /m)
  assert.match(grilling, /\.\/factory review \.factory\/plans\//)
  assert.doesNotMatch(grilling, /❓|➡/)
  assert.match(grilling, /design tree/)
  assert.match(grilling, /frontier/)
  assert.match(grilling, /Finding _facts_ is your job, never the user's/)
  // Version 71: few rounds, a round count, a user limit, the board names, and a clear end.
  assert.match(grilling, /The target is 2 rounds/)
  assert.match(grilling, /Round 1 of about 2/)
  assert.match(grilling, /If the user gives a limit \("1 round only"\), obey it/)
  assert.match(grilling, /\.\/factory milestone list/)
  // Version 72: a scope answer sets the order, not a stop.
  assert.match(grilling, /^- \[ \] Build and continue - /m)
  assert.match(grilling, /^- \[ \] Build, then stop - /m)
  assert.match(grilling, /sets the order, not a stop/)
  assert.match(grilling, /goal done "<what you finished>" --limit/)
  assert.match(grilling, /^- \[ \] Plan only - /m)
  // Version 73: one place to review, and a last page that states the scope.
  assert.match(grilling, /^- \[ \] Finalize the plan - /m)
  assert.match(grilling, /The user reviews in one place/)
  assert.match(grilling, /Do not make a separate HTML page for a plan, a report or a diagram/)
  assert.match(grilling, /Interrogator, the plan review page/)
  // Version 78: a mock shows live inside the plan.
  assert.match(grilling, /a picture line that points to the HTML file of the mock/)
})

test('F126: the skills check with tools first, ask only for the 7 reasons, and ask in one batch on the question page', () => {
  const flat = (p) => read(basic + p).replace(/\s+/g, ' ')
  const cli = flat('.claude/skills/harness-cli/SKILL.md')
  const grilling = flat('.claude/skills/grilling/SKILL.md')
  for (const [name, text] of [['harness-cli', cli], ['grilling', grilling]]) {
    assert.match(text, /check with your own tools what you can check/, name)
    for (const reason of ['money', 'access', 'no-undo', 'people', 'direction', 'look', 'limit']) assert.match(text, new RegExp('`' + reason + '`'), `${name}: ${reason}`)
    assert.match(text, /If none fits, do not ask\. Decide yourself, record the decision with `\.\/factory memory add`, and continue/, name)
    assert.match(text, /Do all work that needs no answer first/, name)
    assert.match(text, /ask them in one batch/, name)
    assert.match(text, /`\.\/factory questions --open` shows/, name)
    assert.match(text, /An answer arrives through `\.\/factory changes`/, name)
    assert.match(text, /--needs <reason>/, name)
  }
  // The agreement names the flag in the one line that shows a wait. It stays under its limit.
  const agreement = read(basic + 'AGENTS.md')
  assert.match(agreement, /ticket wait <id> "<question> - default: <what you do>" --needs <reason>/)
  // 7998 + 35 bytes for the approved wireframe-rounds line in step 3 (D230, 2026-12-08).
  assert.ok(Buffer.byteLength(agreement) <= 8033)
})

test('browser-qa opens one page for each command', () => {
  assert.match(read(basic + '.claude/skills/browser-qa/SKILL.md'), /run one `open` command for each page/)
})

test('verification keeps independent boundaries and requires targeted defect retests', () => {
  const verify = read(basic + '.claude/skills/verify/SKILL.md')
  assert.match(verify, /Not after each ticket/)
  assert.match(verify, /Spawn a subagent/)
  assert.match(verify, /rerun the failing check and affected user journey/)
  assert.match(verify, /at most two proof-fix rounds/)
  assert.match(verify, /Do not write that file by hand and do not run it for a ticket or milestone subset/)
  assert.doesNotMatch(verify, /never themselves\nre-verified/)
})

test('existing root skill mirrors match the basic template', () => {
  for (const name of ['grilling', 'impeccable', 'product-discovery', 'spec', 'verify', 'harness-cli']) {
    const suffix = `.claude/skills/${name}/SKILL.md`
    assert.equal(read(suffix), read(basic + suffix), fileURLToPath(new URL(suffix, root)))
  }
})

test('marketing retains scoped approval and does not infer outcomes from receipts', () => {
  const base = 'madhoob-harness/templates/marketing/.claude/skills/'
  assert.match(read(base + 'grill/SKILL.md'), /clear approved brief is already a plan/)
  assert.match(read(base + 'grill/SKILL.md'), /does not waive checks or external-action limits/)
  assert.match(read(base + 'verify/SKILL.md'), /Rerun the failed check and affected journey/)
  assert.match(read(base + 'verify/SKILL.md'), /does not permit automatic reuse/)
})

test('measurement protocol requires matched scope and does not claim measured improvement', () => {
  const doc = read('madhoob-harness/docs/harness-measurement.md')
  assert.match(doc, /not evidence that the new workflow is faster/)
  assert.match(doc, /same observable acceptance\ncriteria and independent evaluator/)
  assert.match(doc, /including failures, blockers and timeouts/)
  assert.match(doc, /static, reasoned cases, not empirical agent trials/)
})
