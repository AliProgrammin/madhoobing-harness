---
name: app-harness-bundle
description: Copy a new harness version into the desktop and web app bundle, and prove the bundle matches the source.
scope: project
learned-from: C029, C031, C032, F003
menu: copy a new harness version into the app bundle and prove it matches
---

# App harness bundle

The app creates and updates projects from its own copy of the harness in
`madhoobing-harness-ui/resources/harness`. A harness change that is not copied there does not
reach a project made by the app. Copy it in the same pass as each version bump.

The bundle holds only `bin/` and `templates/`. Copy both, then compare them:

```
rsync -a madhoob-harness/bin/ madhoobing-harness-ui/resources/harness/bin/
rsync -a madhoob-harness/templates/ madhoobing-harness-ui/resources/harness/templates/
diff -rq madhoob-harness/bin madhoobing-harness-ui/resources/harness/bin
diff -rq madhoob-harness/templates madhoobing-harness-ui/resources/harness/templates
```

Both `diff` commands must print nothing. Before the copy, run the same `diff` once. A file that
is only in the bundle needs a decision, not a silent `--delete`.

Then run the app tests from `madhoobing-harness-ui`. Several app scripts create projects through
`resources/harness/bin/factory.mjs`, so a broken copy shows there:

```
nice npx vitest run --poolOptions.forks.maxForks=4 --poolOptions.forks.minForks=1
```

With vitest 2.1.9, `--maxWorkers` fails at start ("minThreads and maxThreads must not conflict").
Set the fork limits as shown. `test/git.test.ts` can fail under load. Run it again before you
call it a regression.

The copy does not reach the installed desktop app. That needs a new package build and install,
and the user must say go for it.
