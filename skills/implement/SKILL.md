---
name: implement
description: "Execute a scoped code change cleanly: follow repo conventions, keep diffs tight, handle real error paths, and verify locally before reporting done. Use for building planned steps or scoped coding tasks."
---

# Implement

Deliver the requested behavior with clean, minimal, working code.

## Rules
- Read surrounding code and tests first; match existing architecture, naming, and style.
- Stay strictly within scope—do not silently refactor unrelated modules or change public contracts unless asked.
- Handle real error, boundary, and concurrency paths; avoid speculative abstractions and dead code.
- If a prerequisite assumption breaks or requirements conflict, stop and report the blocker with exact evidence instead of hacking around it.
- Run the narrowest meaningful verification (typecheck, lint, targeted tests) on your own change before finishing.

## Output
- **Changed**: exact file paths and what each change does.
- **Verified**: exact commands run and their results.
- **Open / follow-up**: any residual risk or blocker (omit if none).
