---
name: explore
description: "Read-only codebase and problem discovery: map files, call paths, constraints, invariants, and unknowns with direct evidence. Use before planning, designing, or changing unfamiliar code, or as a research node in `/flow`."
---

# Explore

Read-only discovery. Map reality before deciding or editing anything.

## Rules
- Never modify repository or project files (writing a standalone research report to a caller-designated artifact path outside the repo is fine when requested).
- Read the actual code, config, and tests—never infer behavior from filenames or memory.
- Trace callers, callees, shared state, and hard constraints (types, schemas, runtime limits, existing tests).
- Separate verified facts (with `path:line` or symbol names) from open questions.
- When asked to propose an approach on an open-ended or non-standard problem, ground the proposal directly in what you observed and state its key trade-offs.

## Output
- **Map**: relevant files, entry points, and data/control flow.
- **Constraints & gotchas**: invariants, dependencies, or pitfalls that bound any change.
- **Unknowns**: anything not yet verifiable from the workspace.
- **Proposal** *(only if asked)*: concrete direction and why it fits the observed system.
