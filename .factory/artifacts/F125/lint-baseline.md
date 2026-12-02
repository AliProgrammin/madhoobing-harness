# Lint baseline of the harness repository, 2026-12-02

Command: `npm run lint` (oxlint 1.96.0 with the anti-slop rules, `require-readable-spacing` off).
Time of one full run: 1.34 seconds.
Findings in the old code: 623. They are the baseline. Old code is not a failure: a ticket lints only the files that it changed.

| Rule | Findings |
|---|---|
| `eslint(no-unused-vars)` | 212 |
| `anti-slop(no-conditional-empty-object-spread)` | 162 |
| `anti-slop(no-runtime-typeof)` | 98 |
| `anti-slop(require-safety-comment-for-type-assertion)` | 45 |
| `anti-slop(no-known-value-widening)` | 43 |
| `anti-slop(no-array-filter-map)` | 18 |
| `anti-slop(no-unknown-parameters)` | 13 |
| `unicorn(no-useless-spread)` | 6 |
| `anti-slop(no-unsafe-dictionary-type)` | 5 |
| `unicorn(prefer-string-starts-ends-with)` | 5 |
| `anti-slop(no-shape-in-symbol-names)` | 5 |
| `eslint(no-control-regex)` | 3 |
| `unicorn(no-useless-fallback-in-spread)` | 3 |
| `anti-slop(no-unknown-returns)` | 2 |
| `eslint(no-unused-expressions)` | 2 |
| `anti-slop(no-object-parameters)` | 1 |

## The first real ticket through the lint (2026-12-02, the projects column in the app)

- Files that the ticket changed: 15. Time of the lint on them: 0.36 seconds.
- Findings: 115. In the 3 new files: 17. In old code of the 12 changed files: 98.
- By rule: no-runtime-typeof 51, require-safety-comment-for-type-assertion 17, no-known-value-widening 14, no-conditional-empty-object-spread 14, no-array-filter-map 5, no-unknown-parameters 4, 2 default rules 3, others 2.
- Judgment: the run costs nothing. The fix cost is high for small value: most findings are a matter of style for this code base, not a defect. The lint works on a full file, so a changed file brings its old findings with it.
- No finding was fixed, and no rule was turned off. The owner selects the rule set after this pilot.
