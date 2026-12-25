# 3-Model Research Council

## Hard gate (when to use vs skip)

- **Use ONLY when**: the task has genuine unresolved architectural/design ambiguity, benefits from live web research into comparable products, open-source implementations, specs, or academic papers, or the user explicitly asks for multi-model research.
- **Do NOT use when**: the architecture/spec is already clear, the work is routine feature implementation/refactoring/bug fixing, or a single `explorer` / `planner` pass suffices.

## Council stages

```text
Stage 1 · parallel [shared] (3-Model Research Council)
  ├─ research-1     [researcher · seat 1 · <resolved model/xhigh>]  /research web + codebase proposal (+first-principles, +options, +evidence)
  ├─ research-2     [researcher · seat 2 · <resolved model/xhigh>]  /research web + codebase proposal (+first-principles, +options, +evidence)
  └─ research-3     [researcher · seat 3 · <resolved model/xhigh>]  /research web + codebase proposal (+first-principles, +options, +evidence)
Stage 2 · expand [shared]
  └─ synthesize     [planner · <resolved model/high>]               /plan synthesize proposals & emit implementation stages (+first-principles, +options)
⏸ Ask · approve direction & expanded stages
```

1. **Parallel Research & Proposal (`agents`, `mode: "parallel"`)**:
   - Spawn 3 independent nodes (`research-1`, `research-2`, `research-3`) with `role: "researcher"`, `action: "research"`, and lenses `["first-principles", "options", "evidence"]`.
   - **Omit `preset`, `model`, and `effort`**: `dynamic-flow` automatically assigns seats 1–3 from `roles.researcher.council` in the active profile at `xhigh` effort (and Medium `delegate_task` reads the same 3 seats from `~/.t3/flow-models.json`).
   - Instruct each `researcher` to write its **full proposal to a durable file** in the run's artifact directory (never `/tmp`, never pasted verbatim into `summary`—keep `summary` ≤ 4,000 chars and list the file path in `artifacts`). If the user wants research committed, pass `artifactsDir` or copy into `docs/research/` in the repo.
2. **Synthesis (`plan` or `expand`)**:
   - Feed `inputsFrom: ["research-1", "research-2", "research-3"]` into `role: "planner"` using `/plan` + `/first-principles` + `/options`.
   - Instruct the planner to **read the three proposal files directly from disk** rather than relying on inline summaries, preserve genuine disagreements while grafting the strongest concrete ideas, and keep its own `summary` ≤ 4,000 chars.
3. **Human Gate (`ask`)**:
   - Pause for the user to choose or refine the architectural direction before writing code.
