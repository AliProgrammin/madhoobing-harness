---
name: template-overlay-release
description: Add or update a factory template overlay and prove its source, generated project, and embedded app copy together.
scope: project
learned-from: F042
menu: release a template overlay through the CLI and app
---

# Template overlay release

Keep shared hooks and board rules in the basic template. Put only domain additions and
overrides in the overlay. The CLI composes the overlay for creation, adoption, updates,
and skill changes. Persist the selected template in the project config.

Factory skill metadata belongs at the top level: `harness`, `optional`, `default`, `menu`,
and `order`. A generic skill validator can accept nested metadata that the factory CLI ignores.
Check the actual catalog with `node madhoob-harness/bin/factory.mjs skills list --template marketing --json`.

Create a temporary project with the source CLI. Run its own copied CLI for board checks.
Check its agreement imports, setup route, licenses, tool-reference paths, and empty company context.
Then test adoption, a disabled skill, an edited company file, and an update from a changed template.

After source changes, raise the CLI version and run `node madhoob-harness/test/template-lock.mjs`.
Mirror the source CLI into `.factory/cli.mjs`. Run `npm run embed` in the UI package to refresh
the generated app copy. Never patch the embedded template by hand.

Run app scripts from `madhoobing-harness-ui/`, because their entry paths use the current directory.
Run Electron checks serially when a restart race closes the test window. Distinguish an absent
optional terminal service from a failed project-creation check.
