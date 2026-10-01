# Blind verify - B032 "no CLI command loses a user's text or file"

CLI under test: madhoob-harness/bin/factory.mjs. Scratch projects in /private/tmp/v32.

## Line 1 - 8 parallel memory add keep 8 entries: HOLDS
- 8 parallel `./factory memory add "Par $i"`: 8 `### D` entries, 8 index lines, no stderr.
- 20 adds + 5 report + 3 supersede + 3 goal done (FACTORY_SESSION=s1..3), all parallel: 31 entries, no duplicate ids, all 20 titles, all 3 supersedes, all 5 reports and 3 goals in progress.md.
- 40 parallel adds: found 40 of 40.

## Line 2 - unknown text survives memory add / report / goal done
### FINDING 1 (CRITICAL): CRLF memory.md - memory add deletes every existing entry
Repro:
    cp fresh memory.md; ./factory memory add "First" "f1 BODYONE"; ./factory memory add "Second" "f2 BODYTWO"
    sed -i '' 's/$/\r/' .factory/memory.md      # file now CRLF (Windows editor / git autocrlf)
    ./factory memory add "Third crlf" "f3"
    -> prints "D001  Third crlf", "index: 1 lines"
    grep -c BODY .factory/memory.md  -> 0
Both prior entries (D001, D002) and their text are gone; the new entry reuses id D001.
Same with CR-only line endings ("D001  Third cr", prior entry lost).

### FINDING 2: text a user writes inside the `## Index` section is dropped by memory add
Repro: add "- my own bullet USERBUL" and "Stray note inside index USERNOTE3" under `## Index`, then `./factory memory add A1 t1`.
diff shows both lines removed. No warning. (Help calls the Index "generated", so this may be by design, but it is silent loss of user text.)

### Kept (holds)
- Text before `# Memory`, extra paragraph before `## Index`, note under `## Entries`, a custom `## My Section`, a trailing `## Trailing user section` after Try it yourself: all survive add, supersede, report, goal done, memory index.
  (Side effect: new entries get appended under the user's `## My Section` heading.)
- Empty memory.md: add rebuilds a full file. File with only user notes: notes kept.

### FINDING 1b (CRITICAL): `memory index` on a CRLF memory.md also wipes every entry
    cp crlf.before .factory/memory.md   # 2 entries, CRLF
    ./factory memory index   -> "index rebuilt: 0 lines"; grep -c BODY -> 0
`memory list` says "0 live of 0 entries"; `memory show D002` / `supersede D001` say "no memory entry" (no write, no loss there).

### progress.md: HOLDS
Shapes tried with `report` + `goal done` (FACTORY_SESSION=zz): no heading, user text above `# Progress`, CRLF, CR-only, empty, a different `# Status log` heading. Every user line kept (new reports go on top; old text pushed down).
80 reports onto a file with a bottom user note: note kept, no trimming.
Cosmetic: CRLF/CR files end up with mixed line endings and a duplicate `# Progress` heading.

## Line 3 - uninstall --force from inside: PARTLY HOLDS, with data loss
Setup p4 (created by `factory create`): appended user lines to AGENTS.md, CLAUDE.md, credentials.md, .githooks/pre-push; added user hooks to .claude/settings.json (own Stop group, own PostToolUse, AND one user hook `echo USERSAMEGROUP` inside the harness's PreToolUse Bash group); added a user Stop hook to .codex/hooks.json; own skill .claude/skills/mine; own .opencode/plugins/mine.js.

Holds:
- All harness hook entries are gone from .claude/settings.json (also when I edited their timeout/command first - tested on p4b).
- User Stop group and PostToolUse group, permissions kept. AGENTS.md / CLAUDE.md keep user lines. own skill + own plugin kept. core.hooksPath unset.
- Without --force: refuses, lists files, and names credentials.md: ".factory/credentials.md holds your logins and goes with .factory/ - copy it out first if you need it".

### FINDING 3 (HIGH): uninstall deletes files that `init` explicitly left alone as the user's own
Repro p6: repo with own `./factory` (echo MYOWNFACTORY), own `.githooks/pre-push`, own `.codex/hooks.json` (Stop: echo MYCODEX).
    node factory.mjs init .   -> "left alone (already present): .codex/hooks.json, .githooks/pre-push, factory"
    node .factory/cli.mjs uninstall --force
    -> removed list includes "factory", ".codex/hooks.json", ".githooks/pre-push"; all three files are gone.
The user's own script, git hook and Codex hook config are deleted.

### FINDING 4 (HIGH): user hooks are deleted together with harness hooks
- `.codex/hooks.json` is deleted whole, even when the user added their own Stop hook (USERCODEX) next to the harness one (p4).
- A user hook inside the same matcher group as a harness hook (.claude/settings.json PreToolUse "Bash" group, `echo USERSAMEGROUP`) is removed with the group (p4 inside and p4b from bin).
- An edited `.githooks/pre-push` (user line appended) is deleted.

### FINDING 5 (LOW, not loss): inside-the-project uninstall leaves harness residue that the bin uninstall removes
From inside (`./factory uninstall --force`): `.claude/settings.json` keeps `"outputStyle": "simple-english"` and `.claude/output-styles/simple-english.md` stays - though the dry run says "our hook entries and output style are removed". From the harness bin (`node bin/factory.mjs uninstall <dir> --force`) both are removed. Clean p5 shows it too.
Also: dry run says `.opencode/opencode.json` is "left alone", but --force deletes it when it holds only the harness plugin (inconsistent message, no user data in it).

### credentials naming with --force
`--force` prints ".factory/credentials.md went with .factory/" only after deletion. The name appears before removal only in the non-force refusal run. Exit code of the refusal run is 0.

## Line 4 - newline in title/owner/command refused; `../` in session id refused: PARTLY HOLDS
Refused (exit 2) with LF and with CR:
- `ticket new "a\nb"` / `"a\rb"` -> "error: the title must be one line; it has a line break"
- `ticket new ok --owner "a\nb"` -> "error: --owner must be one line; it has a line break"
- `ticket checks F001 "a\nb"` -> "error: a command must be one line; it has a line break"
- `memory add "a\nb"`, `milestone new "a\nb"` -> refused.
Session id refused (exit 2, "may hold only letters, digits, '.', ':', '_' and '-', and no '..'"):
FACTORY_SESSION=../evil, ../../../tmp/evil, a/b, .., "a\nb" (goal done, ticket move); CLAUDE_CODE_SESSION_ID=../evil; CODEX_SESSION_ID=../evil; `next --session ../evil`.

### FINDING 6 (HIGH): the verify-reminder Stop hook takes `../` from the hook's stdin session_id and overwrites project files
    echo '{"session_id":"../../../memory.md","hook_event_name":"Stop","cwd":"<p7>"}' \
      | CLAUDE_PROJECT_DIR=$PWD env -u CLAUDE_CODE_SESSION_ID node .factory/hooks/verify-reminder.mjs
    head .factory/memory.md   -> {"closed":[],"drained":false}
Whole memory.md replaced by JSON. Same with "../../../../AGENTS.md" -> AGENTS.md overwritten.
"../../../escape" creates .factory/escape. The CLI commands refuse the same id; this hook does not.
Other hooks (claude.mjs, codex.mjs, board-commit.mjs, context-recovery.mjs, cloud-guard, cloud-question) with the same stdin did not change memory.md. Via env vars the hook did not write outside.

### FINDING 7 (LOW): `ticket own <id> "bob\nx"` is not refused
Exit 0, "F002 belongs to bob x" - the newline is folded to a space. No frontmatter injection, but the owner rule says refuse. Same for CR.
Also accepted: `ticket wait F002 "need\nthing"` (folded to a space), `report "a\nb"` and `goal done "a\nb"` write the raw newline into progress.md (not a title/owner/command, so out of scope).
`goal done x --session ../evil`: --session is ignored silently (uses the env id) - no write outside.

## Line 5 - CRLF ticket keeps its title and owner: HOLDS for CRLF, NOT for CR-only
- CRLF (F003, owner alice) and mixed (F005, owner dave): after move in-progress/todo, checks, wait, block, evidence - `ticket show --json` gives 'Crlf ticket title' 'alice' / 'Mixed title' 'dave'; body line USERBODY kept.
### FINDING 8 (MEDIUM): CR-only ticket file loses title and owner as the CLI reads it
    perl -pi -e 's/\n/\r/' F004-cr-only-title.md     # owner carol
    ./factory ticket list          -> "F004   todo         " (blank title)
    ./factory ticket show F004 --json -> title '' owner 'agent'
    ./factory ticket own|wait|block F004 ... -> "error: F004 has no frontmatter" (exit 2)
    ./factory next --peek          -> "implement F004" - a person-owned (carol) ticket is handed to the agent.
Text on disk is kept. `ticket move F004 in-progress` printed the frontmatter error with exit 2, but the file still moved to in-progress/.

## Line 6 - init keeps a user's own ./factory that is not a shim: HOLDS (narrowly)
- Own script (echo MYOWNFACTORY), a directory `factory/`, a symlink `factory -> mytool`: init leaves each alone ("your ./factory is not a factory shim and stays").
- Plain old shim: replaced (expected).
### FINDING 9 (MEDIUM): a user-edited shim is overwritten by init
    ./factory = '#!/bin/sh' + '# my wrapper USERWRAP' + 'export FOO=1' + 'exec node "$(dirname "$0")/.factory/cli.mjs" "$@"'
    node factory.mjs init .  -> "factory (your existing shim now points at the new CLI)"; USERWRAP and export FOO=1 are gone.
### FINDING 10 (CRITICAL): uninstall deletes a user's own `factory/` directory recursively
    repo with factory/notes.txt (USERDIR); init leaves it ("left alone (already present): factory");
    node factory.mjs uninstall idir --force -> lists "factory"; factory/notes.txt is gone.
(Symlink case: the link is removed, its target mytool stays.)

## Line 7 - Madhoobing-harness repo version (read-only): HOLDS
    cat .factory/version -> 20 ; bin/factory.mjs has `const VERSION = "20";`
    cmp .factory/cli.mjs madhoob-harness/bin/factory.mjs -> identical
    ./factory help | grep -i behind -> nothing; same for `status` and `next --peek`.

## Other
- Kill -9 of 15 in-flight `memory add` processes: no stale lock, no corrupt file, next add runs in 0.06s.

## Verdict
| Done-when line | Verdict |
|---|---|
| 8 parallel memory add keep 8 | HOLDS (also 20 mixed, 40) |
| Unknown text survives memory add / report / goal done | DOES NOT HOLD - CRLF/CR memory.md: add and index delete every entry (F1, F1b); text inside `## Index` dropped (F2). progress.md holds. |
| uninstall --force inside: hooks gone, AGENTS/CLAUDE kept, credentials named | PARTLY - hooks gone and AGENTS/CLAUDE kept; credentials named only in the refusal run; deletes user's own factory, factory/ dir, .githooks/pre-push, .codex/hooks.json and a user hook sharing a harness group (F3, F4, F10); leaves outputStyle from inside (F5) |
| Newline in title/owner/command refused; ../ in session id refused | PARTLY - CLI holds; `ticket own` folds instead of refusing (F7); verify-reminder hook takes ../ from stdin session_id and overwrites memory.md / AGENTS.md (F6) |
| CRLF ticket keeps title and owner | HOLDS for CRLF and mixed; CR-only reads blank/agent and next hands it out (F8) |
| init keeps a user's own non-shim ./factory | HOLDS; edited shim is overwritten (F9) |
| Repo .factory/version matches CLI, no false "behind" | HOLDS |

## Round 2 retest
Scratch projects in /private/tmp/v32r2 (made by `factory create` / `factory init` from madhoob-harness/bin/factory.mjs). Same repros as above.

### F1 (CRLF/CR memory.md, memory add): fixed
    ./factory memory add First "f1 BODYONE"; ./factory memory add Second "f2 BODYTWO"; sed -i '' 's/$/\r/' .factory/memory.md
    ./factory memory add "Third crlf" f3   -> "D003  Third crlf", "index: 3 lines", exit 0
    grep -c BODY -> 2; headings D001, D002, D003 all present (CRLF kept)
    CR-only copy: add "Third cr" -> D003, BODYONE and BODYTWO kept. memory show D001 and supersede D001 work on CR-only.

### F1b (memory index on CRLF): fixed
    ./factory memory index -> "index rebuilt: 2 lines"; grep -c BODY -> 2; memory list -> "2 live of 2 entries"

### F2 (user text inside `## Index`): still fails
    add "- my own bullet USERBUL" and "Stray note inside index USERNOTE3" under ## Index; ./factory memory add A1 t1 -> exit 0, no warning
    diff: "6,7d5 < - my own bullet USERBUL < Stray note inside index USERNOTE3"; grep USER -> nothing. Both lines are lost.

### F3 (uninstall deletes files init left alone): fixed
    p6: own ./factory, .githooks/pre-push, .codex/hooks.json; init -> "left alone (already present): .codex/hooks.json, .githooks/pre-push, factory"
    node .factory/cli.mjs uninstall (dry run) -> "left alone: factory (yours), .codex/hooks.json (yours or edited), .githooks/pre-push (yours or edited)"
    uninstall --force -> all three files kept, content unchanged (MYOWNFACTORY, MYPREPUSH, MYCODEX).

### F4 (user hooks deleted with harness hooks): fixed
    p4 (create) + USERSAMEGROUP in harness PreToolUse Bash group, USERSTOP, USERPOST, permissions, USERCODEX in .codex/hooks.json, line in .githooks/pre-push
    ./factory uninstall --force -> .claude/settings.json keeps only user hooks (USERSAMEGROUP in a Bash group, USERSTOP, USERPOST) and permissions;
    .codex/hooks.json keeps USERCODEX, harness codex.mjs entry gone; .githooks/pre-push kept with USERPREPUSH. Same from bin (`uninstall p4b --force`).
    AGENTS.md/CLAUDE.md user lines, own skill and own plugin kept; core.hooksPath unset.

### F5 (inside uninstall leaves outputStyle): fixed
    p4 after ./factory uninstall --force: no "outputStyle" key; .claude/output-styles/ gone.
    Dry run now lists .opencode/opencode.json under "would remove", matching --force.
    Also: --force now prints the credentials.md line before the removed list.

### F6 (verify-reminder takes ../ from stdin session_id): fixed
    transcript with a `./factory next` tool_use so the hook reaches the store; session_id goodid -> writes .factory/state/verify-reminder-goodid
    session_id "../../../memory.md", "../../../../AGENTS.md", "../../../escape", "../evil", "a/b", ".." -> exit 0, no file written
    cmp memory.md and AGENTS.md with copies -> identical; no .factory/escape.

### F7 (ticket own newline): fixed
    ./factory ticket own F001 "bob\nx" -> "error: the owner must be one line; it has a line break", exit 2; same for CR. Owner stays "agent".
    (ticket wait "need\nthing" still folds to a space, exit 0 - out of scope, as before.)

### F8 (CR-only ticket file): fixed
    ticket new "Cr only title" --owner carol, append USERBODY, perl 's/\n/\r/'
    ticket list -> "F002 todo Cr only title (carol)"; show --json -> ["Cr only title","carol"]
    next --peek -> stop, "F002 belongs to carol, not to you"
    ticket own / wait work, exit 0; ticket move F002 in-progress -> exit 0, show gives in-progress, title and owner kept, USERBODY kept.

### F9 (user-edited shim overwritten by init): fixed
    ./factory with "# my wrapper USERWRAP" + "export FOO=1" + exec line; init . -> "your ./factory is not a factory shim and stays"; diff -> identical; ./factory help exit 0.
    Plain old shim still replaced ("your existing shim now points at the new CLI").
    bin uninstall p9 --force -> USERWRAP shim kept.

### F10 (uninstall deletes user factory/ dir): fixed
    idir with factory/notes.txt (USERDIR); init -> "left alone (already present): factory"; uninstall idir --force -> factory/notes.txt = USERDIR.
    Symlink factory -> mytool: link and target both kept.

### New observations
- No new data loss met.
- Behavior (not loss): after uninstall, a kept user-edited .githooks/pre-push no longer runs, because core.hooksPath is unset. The kept file still holds the harness lines (guarded by `[ -f "$hook" ]`, so harmless).

| Finding | Round 2 |
|---|---|
| F1 CRLF/CR memory add | fixed |
| F1b memory index CRLF | fixed |
| F2 text inside ## Index | still fails |
| F3 uninstall deletes init-left files | fixed |
| F4 user hooks deleted | fixed |
| F5 outputStyle residue | fixed |
| F6 verify-reminder ../ session_id | fixed |
| F7 ticket own newline | fixed |
| F8 CR-only ticket | fixed |
| F9 edited shim overwritten | fixed |
| F10 factory/ dir deleted | fixed |
