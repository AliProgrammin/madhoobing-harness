# B026 code review

Result: no concrete defect found in the changed registry code or its test.

Reviewed `madhoobing-harness-ui/src/core/registry.ts` and `test/core.test.ts`. Traced the remove, scan, add, and init handlers in the core and web server.

- Removed projects stay hidden across repeated scans: holds in the test. Scan checks the saved hidden paths before it adds a folder.
- Explicit add restores a removed project: holds in the test. Add clears the matching hidden path. The web init handler also calls add for an existing project folder.
- Unrelated preferences remain intact: holds for skill defaults in the test. The preference writer merges the changed key into the existing object.
- Project files and agent sessions remain intact: the removal path writes only the project registry and preferences. It does not delete project files or stop terminals or agents. The test confirms that the project AGENTS.md still exists.

Check: `npm test -- test/core.test.ts` exited 0. Output: `Test Files 1 passed (1)` and `Tests 9 passed (9)`.

This review did not access the cloud host. The deployed list, all seven folders, running services, and recoverable backups still need deployment evidence from the main agent. This is a code review, not a live deployment verdict.
