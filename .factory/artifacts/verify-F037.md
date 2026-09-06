# F037 independent verification

Result: changes required. This report checks the original feature requirements. It does not use ticket notes or the implementation plan.

## Findings

1. High: polling accepts a new commit snapshot without user review. SourceControl replaces status.indexToken every three seconds. Commit uses that latest token. If another agent stages a file after the user reviews a diff, the next poll lets Commit include that file. The backend token check does not detect this sequence. Root confirmed this finding and is adding an explicit review gate.
2. Medium: a repository path that ends in a space fails with `spawn git ENOENT`. The repository helper uses trimEnd() on the Git root output. This removes valid path characters. Proof: initialize a scratch repository named `repo ` and call status on that exact path.
3. Snapshot contract limit: a pre-commit hook can add unreviewed files to the temporary index. Proof: stage only `reviewed`; create `unreviewed`; install a hook that runs `git add -- unreviewed`; commit the reviewed token. The commit succeeds and `git ls-tree --name-only HEAD` prints both files. This follows normal Git hook behavior, but the strict reviewed-snapshot requirement needs either a guard or an explicit statement that trusted hooks can change the snapshot. Root owns that decision.

## Checks

- `npm test -- test/git.test.ts`: exit 0; 14 tests passed. These cover unborn branches, partial staging, deletion, stale tokens, pathspec characters, Unicode, newlines, rename, binary data, limits, symlinks, nonrepositories, upstream status, conflicts, rejecting hooks, index locks, concurrent staging, and HEAD changes.
- Independent scratch hook proof: exit 0; confirmed the unreviewed file entered the commit.
- Independent scratch trailing-space root proof: exit 0; confirmed the error above.
- Independent scratch 1500-file status: exit 0; returned all 1500 changes in 134 ms.
- Source review: desktop and web use the same core handlers. The panel is between the main board area and Dock. Local storage saves its toggle state. Project keys reset panel state when the project changes. File and diff lists use windowed rendering.
- No live repository Git writes, app installation, app restart, or session stop occurred in this review. Scratch repositories were removed. Root runs browser and package checks separately.

## Focused recheck after fixes

Result: the two required fixes pass this focused review. No new blocking defect was found.

- Source review confirms that polling retains reviewedToken. A new index or HEAD token disables Commit and shows Review staged changes. That action clears the filter, opens a staged diff, and accepts the displayed token. Commit submits reviewedToken. The backend still rejects an index or HEAD change after that token was read.
- Diff loading now depends on every successful refresh, even when status paths and XY codes stay the same. This addresses content changes that do not change porcelain status. Request cleanup prevents an older diff response from replacing a later selection.
- Repository and index paths now remove exactly one final newline from Git output. Valid trailing spaces and newlines remain in the path.
- `npm test -- test/git.test.ts`: exit 0; all 16 tests passed. The new path cases exercise status, stage, diff, commit, and the resulting clean tree with both a trailing space and a trailing newline in the repository name.
- Root set the trusted-hook contract: normal repository hooks may update files. The UI now says this and no longer makes the absolute claim that only initially staged changes enter a commit. The earlier hook proof remains valid behavior under this disclosed contract. Concurrent ordinary staging still cannot enter the locked reviewed index.
- Browser behavior and package checks remain with root. This focused recheck used source review and the backend suite. It did not install or restart the app, stop sessions, or change implementation files.

## Final layout review

Result: no blocking regression found in the narrow-board fix.

- The tabs container now permits shrinking and scrolls its own contents with Source Control both hidden and visible. The Source toggle remains outside that scroll container and does not shrink.
- Tab children keep their width. The rule matches the existing phone layout and does not change the dock width, mount state, or terminal state.
- This was a source review of the CSS and workspace structure. Root owns the reported end-to-end proof at a 1440-pixel viewport with a saved 1100-pixel dock width. No app or process changes occurred in this review.
