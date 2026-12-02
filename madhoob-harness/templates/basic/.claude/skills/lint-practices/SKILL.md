---
name: lint-practices
description: Run the lint tool of the project on the files that a ticket changed, before you say done. Use for a ticket that changes code and for a project with no lint tool.
menu: the lint of the project on the files that you changed, before you say done
order: 5
harness: true
---

# Lint practices

An agent adds code fast. A person reviews it slowly. Thus a check must push each problem back to
the agent before the person sees it. The lint is that check.

## 1. Use the lint tool that the project has

A project that has a lint tool (eslint, biome, oxlint, ruff, golangci-lint) keeps its own tool and
its own rules. Run that tool. Do not add a second one. Look for the tool in the package scripts,
the config files at the root, and the CI steps.

## 2. A TypeScript or JavaScript project with no lint tool

Use the skill `install-anti-slop`.

- Start with a baseline: record the findings of the old code one time. Old code is not a failure.
  Only new findings count.
- Turn the rule `anti-slop/require-readable-spacing` off at the start. It is a style rule, and it
  gave 90% of the findings in a trial. Write this reason in the commit message.
- If the Cloudflare rule set needs no beta dependency, prefer the skill `migrate-oxlint-config`.
  Check its peer dependencies first: `npm view @cloudflare/oxlint-config peerDependencies`. If
  the project must install a beta version of one of them, stay with `install-anti-slop`.

Both skills come from other authors. Do not change their files.

## 3. Other languages

- Python: `ruff check`.
- Go: `go vet`.
- A language with no lint tool on the machine: skip it and say so in one line of the report.

No check fails because a tool is missing.

## 4. Before you say done

1. List the files that the ticket changed. `<base>` is the commit before the first change of the
   ticket. Add by hand each new file that git does not track yet.
2. Run the lint on those files only:

   ```
   git diff --name-only --diff-filter=d <base> -- '*.ts' '*.tsx' '*.js' '*.jsx' | xargs <lint command>
   git diff --name-only --diff-filter=d <base> -- '*.py' | xargs ruff check
   go vet ./<changed package>/...
   ```

   An empty list means that there is nothing to lint.
3. Fix the new findings. Run the lint again.
4. Name the lint command and its exit code in the report. If you leave a finding, say which one
   and why.

## 5. Rules

- A mistake that shows up 2 times becomes a lint rule or a test, not a memory line. A review and
  a session review both count.
- A lint rule does not find a bad design. The plan and the result still need a person.
- Never turn a rule off to make a check pass. A rule leaves only with a reason in the commit
  message.
