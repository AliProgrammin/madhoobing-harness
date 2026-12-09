### D200 - 2026-11-27 - Plan review uses forked AliProgrammin/plannotator as plannotator/ submodule

User chose to fork backnotprop/plannotator into AliProgrammin/plannotator (mounted as git submodule plannotator/ inside Madhoobing-harness) and use it as the primary ./factory review engine instead of maintaining a custom viewer from scratch. The fork adds clickable Q1 decision cards with Something else write-in, Clean default theme with no first-run dialog, no 30s tab-switch dismiss, and auto-close tab on submit; the built-in viewer remains as fallback when plannotator is not installed.

Superseded by: D235
