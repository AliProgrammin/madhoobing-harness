---
id: F125
title: A slop check: the agent runs the lint of the project on the files that it changed, before it says done
milestone: M24
blocked-by: []
waiting-on:
owner: agent
---

## Goal

Code that an agent writes passes a quality lint before a person reviews it, and this costs the agent seconds, not hours.

## Done when

- [ ] The check runs only on the files that the ticket changed. Old code is not a failure: the trial of 2026-12-02 found about 2,150 findings in the app source and about 1,850 in the CLI source with the full anti-slop rule set.
- [ ] A project that has a lint tool (eslint, biome, ruff, golangci-lint) uses its own tool and its own rules. The harness adds no second tool there.
- [ ] A TypeScript or JavaScript project with no lint tool gets oxlint with its default rules, plus a small set of the anti-slop rules that the user approves in a plan. The rule `require-readable-spacing` is not in the set: it gave 90% of the findings and it is a matter of style.
- [ ] The rules are copied into the project (vendored), with the MIT license text of dmmulroy/anti-slop. No rule is loaded from the network at run time.
- [ ] For Python the check uses ruff, and for Go it uses `go vet`. A language with no tool on the machine is skipped with one line that says so. No check fails because a tool is missing.
- [ ] `factory done` warns when the check was not run or is red. It does not refuse.
- [ ] The check on 75 TypeScript files takes less than 2 seconds (measured: 0.6 seconds with the plugin rules, 0.06 seconds with the default rules).
- [ ] When the session review finds the same mistake 2 times, it proposes a lint rule or a test, not a memory line.
- [ ] The grilling skill sorts questions by expected pain: the chance that the decision changes, times how hard the change is. A choice with low expected pain is decided by the agent and listed.

## Steps

- [ ] Build the smallest slice that runs
- [ ] Build the rest
- [ ] Check it as a user
- [ ] Add its entry to the feature map in `.factory/verify.md`
- [ ] Remove what the change orphaned
