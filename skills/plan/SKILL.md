---
name: plan
description: "Converge on an actionable implementation plan: define target outcome, boundaries, key interfaces, ordered verifiable steps, and parallelizable units. Use before non-trivial edits or to synthesize research into executable stages in `/flow`."
---

# Plan

Turn goals and findings into the smallest clear plan that a builder can execute without guessing.

## Rules
- State the target outcome and explicit non-goals up front.
- Ground every file path, interface, and assumption in code already read—do not invent symbols.
- Surface real decisions and trade-offs explicitly; flag anything requiring user sign-off instead of burying it.
- Break work into ordered, independently verifiable steps. Mark which steps touch disjoint files and can run in parallel (`worktree`).
- When synthesizing multiple independent proposals (e.g., from a multi-model research council), preserve real disagreements and graft the strongest concrete pieces rather than averaging them into vague compromises.

## Output
- **Goal & non-goals**: what changes and what stays out of scope.
- **Design & boundaries**: owning modules, key interfaces/contracts, and state ownership.
- **Steps**: ordered list with scope, dependencies, parallelizability, and verification command/check.
- **Open decisions**: items needing user choice before execution.
