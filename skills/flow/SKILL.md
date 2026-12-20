---
name: flow
description: "Dynamic workflow orchestrator on T3 Code: compose atomic action skills (explore, plan, design, implement, verify, review, debug, write) and thinking lenses (first-principles, options, adversarial, evidence, minimal, unslop), route across Small (inline), Medium (delegate_task), and Large (dynamic-flow) tiers, preview the dispatch graph, and execute cleanly. Use when orchestrating multi-step, multi-model, or parallel work in T3 Code."
---

# Flow

Compose atomic skills into a dynamic execution graph and dispatch it on T3 Code.

## 1. Choose the dispatch tier

Route every request to the lightest tier that fits:

| Tier | When to use | Execution | Preview |
| --- | --- | --- | --- |
| **Small** | Scoped 1–2 step work a single model can finish cleanly (or a single-session Claude `ultracode` run); no cross-model review or parallel worktrees needed | **Inline in current thread** — chain atomic skills directly, no child threads | None (state plan in 1 line and start) |
| **Medium** | Clear 2–4 step work needing role-based model routing (e.g., `opus`/`neon` → `astra` → `sonnet` + cross-provider `review`) or 2–3 parallel / `worktree` units, finished interactively in one session | **Current thread + `delegate_task`** — child threads stay nested here and wake automatically | Compact 3–5 line preview (action, model, parallel/worktree); launch after confirmation (skip if user said to proceed) |
| **Large** | Long-running / walk-away work, ambiguous architecture, or anything needing checkpoint durability, `ask` gates, dynamic `expand`, automated `loop` (`verify/review` → `fix`), or a **3-Model Research Council** | **`dynamic-flow` Durable Workflow** (`t3 workflow start dynamic-flow`) with `notifyThreadId` | Full dispatch graph preview before launching |

**Upgrade triggers (Medium → Large):** promote to `dynamic-flow` if the user wants unattended background execution / restart durability / desktop notifications, if the task needs automated multi-round `verify/review → fix` loops, or if architectural uncertainty calls for a 3-Model Research Council + `expand`.

*Out-of-band — Triggers & watchers:* For `every`, `daily`, `webhook`, `issues.opened`, `pullRequests.opened`, `pullRequests.wait`, or `within` pools, author a dedicated `~/.t3/workflows/<name>.ts` following T3 Workflows rules, show a brief summary, and start it after confirmation.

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
   Each writes its **full proposal to a durable file** in the run's artifact directory (never `/tmp`, and never pasted verbatim into `summary`—keep `summary` ≤ 4,000 chars and list the file path in `artifacts`). If the user wants the research committed, pass `artifactsDir` or copy into `docs/research/` in the repo.
2. **Synthesis (`plan` or `expand`)**: feed `inputsFrom: [...]` into `preset: "opus"` (`claude-opus-5-5`) using `/plan` + `/first-principles` + `/options`. Instruct it to **read the artifact files directly from disk** rather than relying on inline summaries, synthesize agreements and trade-offs, and keep its own `summary` ≤ 4,000 chars.
3. **Human Gate (`ask`)**: pause for the user to pick/adjust the direction before writing code.

## 4. Run Medium (`delegate_task`)

For **Medium** tasks, keep orchestration lightweight in the current thread:

1. Show a compact preview before dispatching (unless the user already approved running directly):

```text
Dispatch: Medium (in-thread delegate_task)
1. explore/plan [opus 5.5]   scope boundaries & steps (+minimal)
2. implement    [astra 6.3]  code change (parallel edits use isolation: "worktree")
3. verify       [sonnet 5.5] tests & live checks (+evidence) ∥ review [opus 5.5] (+adversarial)
Proceed, or adjust any step/model?
```

2. Call `orchestrator_capabilities` once per thread before the first `delegate_task`.
3. Dispatch each step with its role-default model (cross-provider `review` relative to the implementer). Use `isolation: "worktree"` for parallel code-editing children.
4. Fix small review findings directly in the current thread instead of spawning another delegate; only spawn a new `delegate_task` for substantial fixes or fresh re-reviews.

## 5. Preview and run Large (`dynamic-flow`)

Before calling `t3 workflow start`, always show a full dispatch graph preview so the user can approve, tweak nodes/models, or opt specific/all Claude nodes into `ultracode` in one reply:

```text
Dispatch: Large · T3 Durable Workflow (dynamic-flow) · Claude ultracode: off (opt-in per node or all)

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

1. If `~/.t3/workflows/dynamic-flow.ts` (or `$T3CODE_WORKFLOWS/dynamic-flow.ts`) is missing or outdated, run `/flow-setup` first.
2. Start the run with a unique `--key` (always pass `notifyThreadId` from `orchestrator_capabilities().parentThreadId`):

```sh
t3 workflow start dynamic-flow --key "<slug>-<timestamp>" --input '<json>'
```

### Multi-milestone auto-copilot vs bounded `loop`

Keep these two concepts strictly separate when designing a `dynamic-flow` graph:

- **Bounded `loop` (`verify/review <=> fix`, capped by `maxRounds`)**: strictly for **convergence** on a single milestone so QA cannot spin in place forever chasing diminishing-return bugs.
- **Milestone progression (`milestone` + per-milestone `agents`/`expand`/`loop`)**: **forward auto-copilot**, not a loop. When the user approves a multi-milestone roadmap (e.g., M1a → M1b → M1c → M1d), put all milestones into **one** `dynamic-flow` run:
  - Give each milestone its own implementation stage (or just-in-time `expand` with `confirm: false` so it plans against the latest landed commits), its own bounded `loop` (`maxRounds: 2..3`), and a trailing `kind: "milestone"` stage.
  - When a `milestone` stage runs, `dynamic-flow` pushes `[dynamic-flow event: milestone-done]` back to the main thread + desktop notification and **automatically advances to the next milestone** without stopping.
  - The run only pauses for human input on genuine blockers (`node-blocked` / `node-failed` → `retry / skip / stop` in place), exhausted `loop` rounds, or explicit unresolved product decisions (`ask` / confirmed `expand`).

### Compact payload shape

Top-level fields accepted by `dynamic-flow`:
- `title`: run display title
- `project`: absolute path to the target repo
- `goal`: concise task description shared across nodes
- `tags?`: string tags for `t3 workflow list --tag`
- `skillsDir?`: override skill folder (defaults to `~/.agents/skills`, fallback `~/.claude/skills`)
- `artifactsDir?`: durable directory for long node outputs and spilled summaries (defaults to `~/.t3/flow-runs/<runId>`, never `/tmp`)
- `defaultUltracode?`: boolean (default `false`); enables Claude `ultracode` across all Claude nodes unless overridden per node
- `notifyThreadId?`: originating T3 thread id (get from `orchestrator_capabilities().parentThreadId`); links the run via `subject` and pushes callbacks back to this thread
- `notifyMode?`: `"gates"` (default: macOS desktop notification on every stage, thread push on approval gates, node failures/blockers, **milestone completions**, and run end) | `"stages"` (also push every stage completion to the thread) | `"off"`
- `desktopNotify?`: boolean (default `true`); macOS desktop notifications on stage/milestone completion, gates, failures/blockers, and end
- `stages`: ordered array of stage objects, each with `id` and `kind`:
  - `kind: "agents"`: `{ mode?: "serial" | "parallel", concurrency?, nodes: [{ id, action, lenses?, task, inputsFrom?, preset?, model?, ultracode?, workspace?, baseRef?, startFromOrigin?, timeout? }] }`
  - `kind: "loop"`: `{ maxRounds?: number, checks: NodeSpec[], fix: NodeSpec }` — bounded `checks` → `fix` convergence loop while any check returns `needs_changes`
  - `kind: "milestone"`: `{ title?, summary?, nextTitle?, inputsFrom? }` — auto-copilot forward checkpoint: reports completed milestone nodes & artifacts back to `notifyThreadId` and immediately advances to the next stage
  - `kind: "expand"`: `{ planner: NodeSpec, confirm?: boolean, askTitle?, timeout? }` — planner returns `{ status, summary, nextStages }` where `nextStages` can emit any stage kind (`agents`, `loop`, `milestone`, `expand`, `ask`, defaulting to `agents` if `kind` is omitted; max nesting depth 3). Writes full plan to `<runDir>/plan-<stageId>.md` when `confirm !== false`; set `confirm: false` on subsequent milestones inside an already-approved auto-copilot roadmap
  - `kind: "ask"`: `{ title, choices?, inputsFrom?, timeout? }` — explicit human decision gate

### Handling `[dynamic-flow event]` callbacks

When `dynamic-flow` pushes an event back into this thread:
- `expand-approval` / `gate` / `node-failed` / `node-blocked`: read any referenced plan/artifact file (so nothing is truncated), present a concise summary + the exact choices to the user, and once they reply submit via the provided `t3 workflow signal ... --run <id> --wait <wait>` command. (`node-blocked` stays paused in place—once the blocker is resolved, `retry` resumes the same run without rebuilding it.)
- `milestone-done`: relay a concise milestone progress report (what landed + key artifacts) and confirm auto-copilot is advancing to the next milestone; do not stop the run or start extra work.
- `stage-done` / `run-ended`: relay a concise summary with artifact paths; do not start extra work unless asked.

### Prompt-budget & handoff hygiene

- T3 Code enforces a **120,000-character per-message limit**. `dynamic-flow` automatically spills any node `summary` > 4,000 chars into `artifactsDir` and enforces a hard 90,000-char brief cap, passing file paths to downstream nodes.
- Never instruct nodes to stuff multi-page proposals into `summary`, and never use `/tmp` for durable workflow handoffs (runs can pause for days and `/tmp` gets cleared).

After launching, report the run id and confirm that milestone updates, approval gates, blockers/failures, and completion will push directly back to this thread (with desktop notifications on each stage).
