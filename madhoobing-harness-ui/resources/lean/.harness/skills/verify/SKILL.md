---
name: verify
description: Use the app like a real user when the features of a plan are done. Plan deeper checks for a risky change (permissions, payments, a migration, deleted data), for a result that an ordinary test cannot show, or when the user asks for proof. Not for an ordinary change that the project's tests cover, and not before each commit.
---

# Prove the outcome

When `.harness/skills/project-verify/SKILL.md` exists, read it first. It has only the facts of this app: how to start it, the test account, what breaks it. Correct a line that is wrong. When it is missing and you started the app, copy the form `.harness/skills/upkeep/forms/project-verify.md` there, fill it with what you ran, and add its line to "Project rules" in AGENTS.md.

Start with the acceptance example in the request or the feature note. State what would disprove it. Check project scripts, CI and source conventions before choosing a tool. Use the smallest applicable set below. Combine rows when the change crosses boundaries.

| Change | Run first | Then verify |
| --- | --- | --- |
| Prose or a small config | Check links, parse config or run its validator | Confirm the reader or consumer sees the intended result |
| Logic, CLI or API | Relevant lint, type checks and focused tests | Call the public interface with valid and invalid inputs. Check output, exit code and side effects |
| Database or permissions | Schema and migration checks in a disposable database | Read back from a fresh session. Exercise the denied case and check that no state leaked or changed |
| Web UI | Relevant static checks and component tests | Use playwright-cli with the project browser. Interact, submit, reload and inspect the result at the affected sizes |
| Native app or OS interaction | Build and run relevant tests | Use agent-desktop on the intended window. Inspect accessibility state, perform the action, inspect again and confirm the persisted effect |
| Shared contracts or high-risk changes | Check callers and compatibility | Expand regression coverage, test recovery and isolate an independent acceptance scenario |

`node --test .harness/test/harness.test.mjs` checks the harness itself. Use the application's own commands for application behavior. For a bug, demonstrate the failure first where practical. A test that also passes with the bug present needs a better assertion.

Before web QA run node .harness/setup.mjs. Use --config=.harness/state/playwright.json with playwright-cli open. Use an isolated session. For desktop work, check agent-desktop status and identify the correct window. If access is missing, report precisely what remains unchecked. Never claim a web test covered the native shell.

## Try the failure most likely to matter

Choose cases that fit the feature. Recheck the original workflow after a new requirement.

- Limits and dates. Try the exact boundary and one step outside it through both UI and API. Check a day change in the user's time zone.
- Concurrent edits. Save from two sessions. Verify the loser sees current data and keeps the draft. Type again before a delayed reply arrives.
- Live updates. Delay a response beyond the refresh interval. Check for a stale warning, then restore the connection and confirm the latest state appears.
- Identity and history. Check a fresh session and a different user. Read the stored actor and history. Name any simulated identity.
- Screens. Inspect a narrow viewport with long and missing values. Distinguish actions from status. Confirm a disabled action explains why.
- Exports. Parse the result independently. Check quoting and formula-like input in the intended consumer.

Run available owner scenarios separately from the implementation tests. Keep the expected outcomes in an owner-controlled location. Report missing or failing coverage. Do not change those scenarios to fit the implementation.

## Use the app like a real user

Features work alone and break together, and the builder does not see it. So when the features of a plan are done, one tester that did not build them uses the whole app like a person. Do it once for all of them, not once for each slice, because the connections matter most and each run costs money. Skip it when no person can see the change.

1. Write `.harness/state/brief.md` as in the next section. Each line under `# Done when` is one journey of one person through several features, for example "Sara books a trip on her phone, and the driver sees it in his list". Add the older features that touch the new ones.
2. Choose the tester with steps 2 and 3 of the next section: an everyday model of a different vendor at medium effort. Use one tester. Add a second one only for a different kind of person, such as an admin and a customer.
3. Run it in the background: `node .harness/skills/verify/second-check.mjs run .harness/state/brief.md --user --browser --model <name> --why "<one sentence>"`. Leave out `--browser` for a tool with no screen. With no other vendor, or after exit 3, use `prepare <brief> --user --browser` and one fresh subagent.
4. The tester works on a copy with test data. If the app cannot run as a copy, or the project forbids checks on this computer, give the same journeys to a fresh subagent for the test site, with a test account. Never use the live site, a real customer or a real payment.
5. Fix the real defects, then run `confirm <folder>`. If one is still there, fix it and confirm one more time. Then stop, and report what is open.
6. Write `**User test** passed on <date> - <tester>, <number> journeys, <what is open>` below the status of each finished slice. If no person can see the change, write `**User test** not needed - <the reason>`.

If the same plan has a risky change, do both in one run: put the risky results in the same brief.

## One second check for a risky change

The builder misses its own blind spots, so a risky change gets one check by a reviewer that did not build it. Use it only for permissions, payments, a migration, deleted data, secrets or production, once, after your own checks pass. Skip it for other work.

1. Write `.harness/state/brief.md` with exactly three headings: `# Goal`, `# Done when` (one list line for each result) and `# How to run` (start command, test data, routes or screens). Leave out what you built, how, and your doubts, because they lead the reviewer to your blind spots.
2. Run `node .harness/skills/verify/second-check.mjs models` to see the reviewers on this computer. Prefer a different vendor.
3. Choose the model for this change, not by habit. Ask what a miss costs, and how hard the fault is to see.
   - Start with the everyday model of the vendor at medium effort. It is enough when the brief has clear results that the reviewer can try one by one.
   - For permissions, secrets and payments, some models refuse or leave out the cases. In our test of 2026-12-22, `gpt-6.2-sol` did. `gpt-6.1-terra` and Claude Sonnet found every planted fault, as the strongest models did. Test again when the models change.
   - Take the strongest model only when a miss cannot be undone or shows one person's data to another, and the fault can hide in how parts work together or in timing. Also take it when an everyday model left a line of the brief open.
   - Do not take the smallest model. A weak reviewer finds little more than the builder.
   - For screens, prefer a model whose description names visual work or computer use.
4. Run `node .harness/skills/verify/second-check.mjs run .harness/state/brief.md --model <name> --why "<one sentence>"`. Add `--browser` for a web page. It can take 10 minutes, so run it in the background and continue with other work.
5. Exit 3 means no different vendor, a refusal, or a line that nobody checked. Then run `prepare` with the same brief and give its text to one fresh subagent. Choose the subagent's model with step 3 too. A fresh subagent has not seen this conversation. If you cannot start one, say that the change had no second check.
6. Only the `confirmed` list counts, because the script repeated each defect. Judge each one: `whoMeetsIt` must be a real person in a likely situation, because reviewers also report rare cases on correct code. Fix the real ones, then run `confirm <folder>` to repeat the same defects on your new code. Do not start a second review.

Report the reviewer, why you chose it, the defects that it proved, and each line that stayed open.

## Choose evidence

- Text or data change: a named assertion, command and observed value can suffice.
- Visible result: one screenshot if seeing it helps the reader.
- Layout regression: a matched pair with identical data and viewport when comparison matters.
- Timing, drag, navigation or a failure across steps: a short clip if a still cannot show the behavior.

Use synthetic data. Explain whether images compare versions or states of one build. Never capture credentials or unrelated windows. Close only the processes and sessions you started.

## Fix and repeat

Fix the earliest cause and rerun the failing check, then affected neighbors. If the same failure persists twice, revisit assumptions. After any consequential edit, discard stale conclusions. Keep blocked or required skipped checks open. Never weaken an acceptance condition to make a check pass.

For a sequence of actions, copy assets/property-checker.mjs to the project's tests. Replace the sample implementation and model with real functions, inputs, transitions and invariants. Run the copy with Node and --json. Replay counterexamples. Report bounds. The example alone proves nothing about the application.

## Share the result

For Node tests run `node .harness/skills/verify/proof.mjs feature-name test/feature.test.mjs src/feature.mjs`. Additional input files are optional. Include changed implementation files for change detection. Use `t.diagnostic('Observed ' + safeSummary)` after an assertion. Save optional media under `process.env.PROOF_DIR` using short names like `result.png` or `flow.webm`. The report links the files it finds.

For other stacks use the native runner. Put the same facts in .harness/slices/<feature>.md when a slice exists. Include the environment, command, what was exercised, result, any simulation and outstanding gaps. The command and observed result must stand on their own without local media.

On resume, use `node .harness/skills/verify/proof.mjs --check feature-name`. This compares the latest run with the listed files. Rerun if dependencies, configuration or the environment changed. Before handoff, check the diff and Git status. For a requested commit, verify the committed files and report its ID or the failure.
