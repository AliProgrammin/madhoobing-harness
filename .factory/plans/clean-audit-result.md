# What the audit found in 4 projects that agents built

**Answer:** the code inside the files is clean. The waste is around the code.

| Clean | Number in 4 projects |
|---|---|
| TODO and FIXME marks | 4 |
| Commented-out code | about 40 lines |
| Backup copies (`.bak`, `.old`) | 0 |
| Dead code inside source files | under 500 lines of 660,000 |

## The waste, by kind

| Kind | Where | Amount |
|---|---|---|
| Board ids in product text | all 4 | 12,530 ids in 2,126 files. Some are in help text and in text for the model. |
| Content that is not product | orlan-claude, beyonway-surf | 31,000 lines of course transcripts, 28 MB of source art in the public folder |
| Copies kept by hand, with no check | Forge, orlan-claude | 6,300 lines. A copy can drift from its source. |
| Tool output in git or in the tree | 3 projects | 25 browser snapshots in git, a 49 MB binary, 3.7 GB of test output on disk |
| One-off scripts kept after use | 3 projects | about 1,000 lines |
| Very large files | 3 projects | 20 files over 1,500 lines. One CSS file has 16,424 lines. |
| Template leftovers | beyonway-surf | The README is still the harness template. One test checks that 1 + 1 = 2. |

## Structure, per project

| Project | Grade | Why |
|---|---|---|
| Forge (docker-manged-agent) | mixed | Clear layout. But 13 chart files are hand copies, and 2 web UIs exist side by side. |
| orlan-claude | mixed | Clean app and package layout. But `business/` is not product, and 14 files are too large to read. |
| igrafx-trial | mixed, near good | Standard layout. But 75 scripts have no entry in the README. |
| beyonway-surf | mixed | Small and clear. But the README does not describe the game. |

**Not checked:** no build or test ran, so code that loads by a computed name can hide. No secret scanner ran.

Full lists: `/private/tmp/claude-501/code-audit/`
