---
name: flow
description: "Dynamic workflow orchestrator on T3 Code: compose atomic action skills (explore, plan, design, implement, verify, review, debug, write) and thinking lenses (first-principles, options, adversarial, evidence, minimal, unslop), preview the dispatch graph, and execute via T3 Durable Workflows (`dynamic-flow`) or inline/delegated runs. Use when orchestrating multi-step, multi-model, or parallel work in T3 Code."
---

# Flow

Compose atomic skills into a dynamic execution graph and dispatch it on T3 Code.

## 1. Choose the dispatch tier

- **Small / single-model work** (1–2 steps, localized change, or a task you want to run single-session with Claude's own `ultracode` + atomic skills inline): stay in the current thread—compose atomic skills inline or run one `delegate_task`. Do not spin up a durable workflow unnecessarily.
- **Multi-stage / parallel / multi-model / human-gated** (default for non-trivial work needing cross-provider review, 3-model council, parallel worktrees, or durable checkpoints/approvals): dispatch via the `dynamic-flow` T3 Durable Workflow (`t3 workflow start dynamic-flow`). Install or update it via `/flow-setup`.
- **Triggers or long-lived watchers** (`every`, `daily`, `webhook`, `issues.opened`, `pullRequests.opened`, `pullRequests.wait`, `within` pools): author a dedicated `~/.t3/workflows/<name>.ts` file following T3 Workflows rules, show a brief summary, and start it after confirmation.

## 2. Atomic building blocks

Combine **1 Action + 0..N Lenses** per node:

- **Actions**: `/explore`, `/plan`, `/design`, `/implement`, `/verify`, `/review`, `/debug`, `/write`
- **Lenses**: `/first-principles`, `/options`, `/adversarial`, `/evidence`, `/minimal`, `/unslop`

## 3. Lightweight Role → Model defaults

Override any node when the user asks; otherwise route by action. Inside `dynamic-flow`, Claude nodes default to `ultracode: false` (to avoid nested double-orchestration) and can be opted into `ultracode: true` per node or run-wide during flow graph review:

| Action | Preset | Provider / Model | Effort | Notes |
| --- | --- | --- | --- | --- |
| `explore` | `neon` | `antigravity` / `gemini-4-neon` | `medium` | Fast read-only discovery |
| `design` | `neon` | `antigravity` / `gemini-4-neon` | `high` | UI/UX structure & prototypes |
| `plan` | `opus` | `claudeAgent` / `claude-opus-5-5` | `high` | Synthesis, boundaries, decomposition |
| `implement` | `astra` | `codex` / `gpt-6.3-astra` | `high` | Parallel edits use `workspace: "worktree"` |
| `debug` | `astra` | `codex` / `gpt-6.3-astra` | `high` | Root-cause repro & fix |
| `verify` | `sonnet` | `claudeAgent` / `claude-sonnet-5-5` | `medium` | Real tests, builds, live checks |
| `review` | `opus` | `claudeAgent` / `claude-opus-5-5` | `high` | Always cross-provider from implementer (flips to `astra` if implementer was Claude) |
| `write` | `sonnet` | `claudeAgent` / `claude-sonnet-5-5` | `medium` | PR bodies, docs, visuals |

### Complex or non-standard tasks: 3-Model Research Council

When a task is complex, architectural, ambiguous, or has no standard paradigm:
1. **Parallel Research & Proposal (`agents`, `mode: "parallel"`)**: run three independent `/explore` nodes with lenses `["first-principles", "options", "evidence"]`—one on each model family:
   - `preset: "opus"` (`claudeAgent` / `claude-opus-5-5`)
   - `preset: "astra"` (`codex` / `gpt-6.3-astra`)
   - `preset: "carbon"` (`antigravity` / `gemini-4-carbon`)
   Each independently explores the workspace and proposes its own solution.
2. **Synthesis (`plan` or `expand`)**: feed all three proposals (`inputsFrom: [...]`) into `preset: "opus"` (`claude-opus-5-5`) using `/plan` + `/first-principles` + `/options` to synthesize agreements, surface genuine trade-offs, and propose the execution plan.
3. **Human Gate (`ask`)**: pause for the user to pick/adjust the direction before writing code.

## 4. Preview the dispatch graph before launching

Before calling `t3 workflow start`, always show a compact dispatch preview so the user can approve, tweak nodes/models, or opt specific/all Claude nodes into `ultracode` in one reply:

```text
Dispatch: T3 Durable Workflow (dynamic-flow) · Claude ultracode: off (opt-in per node or all)

Stage 1 · parallel [shared]
  ├─ explore-opus   [opus 5.5]   research & propose (+first-principles, +options, +evidence)
  ├─ explore-astra  [astra 6.3]  research & propose (+first-principles, +options, +evidence)
  └─ explore-carbon [carbon]     research & propose (+first-principles, +options, +evidence)
Stage 2 · expand [shared]
  └─ synthesize     [opus 5.5]   /plan synthesize proposals & emit implementation stages (+first-principles)
⏸ Ask · approve direction & expanded stages (supports approve / approve-ultracode / stop)
Stage 3 · loop ≤ 2
  ├─ verify         [sonnet 5.5] run tests & checks (+evidence)
  ├─ review         [opus 5.5]   cross-provider diff critique (+adversarial)
  └─ fix (on fail)  [astra 6.3]  /implement fix blocking findings (+minimal)
Stage 4 · serial
  └─ write          [sonnet 5.5] PR / change summary (+unslop)

Launch as planned, or adjust any stage/model (or enable ultracode on specific/all Claude nodes)?
```

## 5. Run `dynamic-flow`

1. If `~/.t3/workflows/dynamic-flow.ts` (or `$T3CODE_WORKFLOWS/dynamic-flow.ts`) is missing or outdated, run `/flow-setup` first.
2. Start the run with a unique `--key`:

```sh
t3 workflow start dynamic-flow --key "<slug>-<timestamp>" --input '<json>'
```

### Compact payload shape

Top-level fields accepted by `dynamic-flow`:
- `title`: run display title
- `project`: absolute path to the target repo
- `goal`: concise task description shared across nodes
- `tags?`: string tags for `t3 workflow list --tag`
- `skillsDir?`: override skill folder (defaults to `~/.agents/skills`, fallback `~/.claude/skills`)
- `defaultUltracode?`: boolean (default `false`); enables Claude `ultracode` across all Claude nodes unless overridden per node
- `stages`: ordered array of stage objects, each with `id` and `kind`:
  - `kind: "agents"`: `{ mode?: "serial" | "parallel", concurrency?, nodes: [{ id, action, lenses?, task, inputsFrom?, preset?, model?, ultracode?, workspace?, baseRef?, startFromOrigin?, timeout? }] }`
  - `kind: "ask"`: `{ title, choices?, inputsFrom?, timeout? }`
  - `kind: "expand"`: `{ planner: NodeSpec, confirm?: boolean, askTitle?, timeout? }` — planner returns `{ status, summary, nextStages }` which execute dynamically after optional approval
  - `kind: "loop"`: `{ maxRounds?: number, checks: NodeSpec[], fix: NodeSpec }` — repeats `checks` → `fix` while any check returns `needs_changes`

After launching, report the run id and how to track or answer questions (`Open workflows` / `Needs you` in T3, or `t3 workflow show <run>`).
