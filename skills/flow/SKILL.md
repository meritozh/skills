---
name: flow
description: "Dynamic workflow orchestrator on T3 Code: compose atomic action skills (explore, plan, design, implement, verify, review, debug, write) and thinking lenses (first-principles, options, adversarial, evidence, minimal, unslop), preview the dispatch graph, and execute via T3 Durable Workflows (`dynamic-flow`) or inline/delegated runs. Use when orchestrating multi-step, multi-model, or parallel work in T3 Code."
---

# Flow

Compose atomic skills into a dynamic execution graph and dispatch it on T3 Code.

## 1. Choose the dispatch tier

- **Small / interactive short-to-medium work** (1–3 stages, single-session Claude `ultracode`, or interactive multi-model steps that do not need server-restart durability): stay in the current thread—compose atomic skills inline or dispatch T3 `delegate_task` children (native child threads stay visible directly under your thread and wake it automatically when done).
- **Long-running / durable / checkpointed pipelines** (multi-stage builds, 3-model council → expand → multi-step implementation → verify/review loop): dispatch via the `dynamic-flow` T3 Durable Workflow (`t3 workflow start dynamic-flow`). Install or update it via `/flow-setup`. Always pass `notifyThreadId` (from `orchestrator_capabilities().parentThreadId`) so gates, failures, and completion push straight back to this thread.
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
   Each writes its **full proposal to a durable file** in the run's artifact directory (never `/tmp`, and never pasted verbatim into `summary`—keep `summary` ≤ 4,000 chars and list the file path in `artifacts`). If the user wants the research committed, pass `artifactsDir` or copy into `docs/research/` in the repo.
2. **Synthesis (`plan` or `expand`)**: feed `inputsFrom: [...]` into `preset: "opus"` (`claude-opus-5-5`) using `/plan` + `/first-principles` + `/options`. Instruct it to **read the artifact files directly from disk** rather than relying on inline summaries, synthesize agreements and trade-offs, and keep its own `summary` ≤ 4,000 chars.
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

Top-level fields accepted by `dynamic-flow` (v3):
- `title`: run display title
- `project`: absolute path to the target repo
- `goal`: concise task description shared across nodes
- `tags?`: string tags for `t3 workflow list --tag`
- `skillsDir?`: override skill folder (defaults to `~/.agents/skills`, fallback `~/.claude/skills`)
- `artifactsDir?`: durable directory for long node outputs and spilled summaries (defaults to `~/.t3/flow-runs/<runId>`, never `/tmp`)
- `defaultUltracode?`: boolean (default `false`); enables Claude `ultracode` across all Claude nodes unless overridden per node
- `notifyThreadId?`: originating T3 thread id (get from `orchestrator_capabilities().parentThreadId`); links the run via `subject` and pushes callbacks back to this thread
- `notifyMode?`: `"gates"` (default: macOS desktop notification on every stage, thread push on approval gates, node failures, and run end) | `"stages"` (also push every stage completion to the thread) | `"off"`
- `desktopNotify?`: boolean (default `true`); macOS desktop notifications on stage completion, gates, failures, and end
- `stages`: ordered array of stage objects, each with `id` and `kind`:
  - `kind: "agents"`: `{ mode?: "serial" | "parallel", concurrency?, nodes: [{ id, action, lenses?, task, inputsFrom?, preset?, model?, ultracode?, workspace?, baseRef?, startFromOrigin?, timeout? }] }`
  - `kind: "ask"`: `{ title, choices?, inputsFrom?, timeout? }`
  - `kind: "expand"`: `{ planner: NodeSpec, confirm?: boolean, askTitle?, timeout? }` — planner returns `{ status, summary, nextStages }`; writes full plan to `<runDir>/plan-<stageId>.md` and asks for approval before running dynamically
  - `kind: "loop"`: `{ maxRounds?: number, checks: NodeSpec[], fix: NodeSpec }` — repeats `checks` → `fix` while any check returns `needs_changes`

### Handling `[dynamic-flow event]` callbacks

When `dynamic-flow` pushes an event back into this thread:
- `expand-approval` / `gate` / `node-failed`: read any referenced plan/artifact file (so nothing is truncated), present a concise summary + the exact choices to the user, and once they reply submit via the provided `t3 workflow signal ... --run <id> --wait <wait>` command.
- `stage-done` / `run-ended`: relay a concise summary with artifact paths; do not start extra work unless asked.

### Prompt-budget & handoff hygiene

- T3 Code enforces a **120,000-character per-message limit**. `dynamic-flow` v3 automatically spills any node `summary` > 4,000 chars into `artifactsDir` and enforces a hard 90,000-char brief cap, passing file paths to downstream nodes.
- Never instruct nodes to stuff multi-page proposals into `summary`, and never use `/tmp` for durable workflow handoffs (runs can pause for days and `/tmp` gets cleared).

After launching, report the run id and confirm that approval gates, failures, and completion will push directly back to this thread (with desktop notifications on each stage).
