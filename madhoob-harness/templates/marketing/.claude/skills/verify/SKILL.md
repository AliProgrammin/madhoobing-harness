---
name: verify
description: Check marketing deliverables and campaign results against the agreed brief. Use before delivery and at campaign or milestone boundaries.
harness: true
menu: check the deliverable and distinguish measured results from forecasts
order: 4
---

# Verify

Read `.factory/verify.md` first: how to open each deliverable and check it as its reader does.
Use the ticket's Done-when list as the requirement. Select checks that can detect a defect in
the actual output. Run the checks and retain the evidence under `.factory/artifacts/`.

| Work | Evidence |
|---|---|
| Research and strategy | Traceable sources, dates, assumptions, options, and the decision they support |
| Copy and communications | Approved claims, correct names and offers, brand voice, links, language and audience review |
| Images, video, print | Opened final exports, dimensions, margins, fonts, copy, asset rights, and required delivery formats |
| Budgets and plans | Recalculated totals, currency and tax treatment, planned versus committed versus actual costs |
| Events and suppliers | Agreed scope, owner, schedule, dependencies, handoff records, and evidence of completion |
| Live campaigns | Correct account, targeting, dates, spend limits, tracking, and a read-back of the resulting state |
| Performance reports | Source export, metric definition, time window, attribution limits, and reproducible calculations |

Use a self-check for a small internal edit. For a campaign deliverable, add a second reading
against the brief. At a milestone or higher-risk external boundary, use an independent agent
with the original requirements and final artifacts when available. Do not provide the intended verdict.
If the runtime cannot delegate, record that limit and do the review yourself.

Do not claim a human review occurred from a receipt alone. Record who reviewed what and when.
Do not infer campaign effectiveness from a successful render or a delivered file.
Mark unavailable performance data as unavailable and distinguish forecasts from observations.

Fix defects within the ticket before closing it. Record unrelated findings for later work.
Rerun the failed check and affected journey after each fix. Do not start a full independent review
for each finding. A ticket or a milestone gets at most two proof-fix rounds. Do not start a third.
After the second round, report the outcomes that still fail as incomplete.
A receipt describes its named scope; it does not prove campaign effectiveness, human approval
or repository-wide verification, and does not permit automatic reuse.
Attach evidence with `factory ticket evidence`, record checks that actually passed, and report
the result. A missing login does not make a live action pass. Report the draft and the blocked action.
