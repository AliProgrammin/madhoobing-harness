### D238 - 2026-12-09 - Cloud deployment skills stay on the runner and Git ignores them

After a cloud project has its release command and access, the runner gets a project-specific deployment skill that Git ignores, outside shared templates and local agent catalogs (user, 2026-09-11). Orbit uses orbit-release this way; do not configure other projects before their setup, and do not remove other cloud projects without a keep list and a deletion scope.

Supersedes: D099
