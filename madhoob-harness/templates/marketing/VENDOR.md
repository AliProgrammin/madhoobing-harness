# Vendored marketing skills

This template includes skills from [coreyhaines31/marketingskills](https://github.com/coreyhaines31/marketingskills) at commit `5b2c0007766c6a1cf1d53fd8fc73e979e0821022`. The source manifest is `.template.json` in the harness repository. Each imported skill and the shared tool folder include the upstream MIT `LICENSE`. The harness adds frontmatter metadata and keeps the imported skill bodies intact.

To update the source template, set the reviewed commit in `.template.json`, then run `node madhoob-harness/scripts/update-marketing-vendor.mjs` from the harness repository. Review the diff and update this pin record before release. The generated company project does not need that repository to use its installed skills.

The upstream `tools/` directory is shipped at `.claude/tools/`. Imported skills refer to this path with their existing relative links. It is support data, not an enabled skill.
Commands shown as `node tools/...` in upstream examples run from `.claude/`, or use the `.claude/tools/...` path from the project root. Access and action limits still apply.

The import also removes stray single trailing spaces from the copywriting framework reference. Markdown line breaks stay intact.

The overlay also contains local setup, routing, operations, tool onboarding, and scene composition guidance. Those files are not upstream files.
