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

test('grill starts from project evidence and has a material-uncertainty stop condition', () => {
  const grill = read(basic + '.claude/skills/grill/SKILL.md')
  assert.match(grill, /Start with repository evidence and project decisions/)
  assert.match(grill, /Stop research when each material question has evidence/)
  assert.match(grill, /Unrelated questions do not extend the loop/)
  assert.match(grill, /tenant boundary is unclear/)
  assert.match(grill, /Do not spend credits, deploy or change external state/)
  assert.doesNotMatch(grill, /Research always creates new questions|\*\*The internet\.\*\*/)
  assert.match(grill, /build the local mock at once through `design-mock`\. Do not ask/)
  assert.match(grill, /Start the clear part of the request at once/)
  assert.doesNotMatch(grill, /offer a local mock/)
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
  for (const name of ['grill', 'verify', 'harness-cli']) {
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
