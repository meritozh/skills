---
name: flow
description: "Dynamic workflow orchestrator on T3 Code: compose atomic action skills (explore, plan, design, implement, verify, review, debug, write) and thinking lenses (first-principles, options, adversarial, evidence, minimal, unslop) onto shared effort-tiered roles (explorer, worker, verifier, planner, reviewer, migrator, hard-case), route across Small (inline + harness subagents), Medium (delegate_task), and Large (dynamic-flow) tiers with flexible profile/model mapping, preview the dispatch graph, and execute cleanly. Use when orchestrating multi-step, multi-model, or parallel work in T3 Code."
---

# Flow

Compose atomic skills into a **role-driven** execution graph and dispatch it across Small, Medium, and Large tiers.

## 1. Choose the dispatch tier

**Claude `ultracode` passthrough:** If the main session has Claude `ultracode` enabled, **do not perform any `/flow` orchestration** (no dispatch graph, no `delegate_task`, no `dynamic-flow`)—hand execution completely to Claude Agent's own dynamic workflow.

Otherwise, route every request to the lightest tier that fits:

| Tier | When to use | Execution | Preview |
| --- | --- | --- | --- |
| **Small** | Scoped 1–2 step work a single harness can finish cleanly; no cross-provider review or parallel worktrees needed | **Inline in current harness + native subagent roles** — stay on balanced main session, delegate specialized subtasks by role (`explorer`, `worker`, `verifier`, `planner`, `reviewer`, `migrator`, `hard-case`) | None (state plan in 1 line and start) |
| **Medium** | Clear 2–4 step work needing cross-provider role routing (e.g., `planner` → `worker` → `verifier` + cross-provider `reviewer`) or 2–3 parallel / `worktree` units, finished interactively in one session | **Current thread + `delegate_task`** — resolve each role via `~/.t3/flow-models.json` + active `profile`; child threads stay nested here and wake automatically | Compact 3–5 line preview (role, action, model/effort, parallel/worktree); launch after confirmation (skip if user said to proceed) |
| **Large** | Long-running / walk-away work, ambiguous architecture, or anything needing checkpoint durability, `ask` gates, dynamic `expand`, automated `loop` (`verify/review` → `fix`), or a **3-Model Research Council** | **`dynamic-flow` Durable Workflow** (`t3 workflow start dynamic-flow`) with `notifyThreadId` | Full dispatch graph preview before launching |

**Upgrade triggers (Medium → Large):** promote to `dynamic-flow` if the user wants unattended background execution / restart durability / desktop notifications, if the task needs automated multi-round `verify/review → fix` loops, or if architectural uncertainty calls for a 3-Model Research Council + `expand`.

*Out-of-band — Triggers & watchers:* For `every`, `daily`, `webhook`, `issues.opened`, `pullRequests.opened`, `pullRequests.wait`, or `within` pools, author a dedicated `~/.t3/workflows/<name>.ts` following T3 Workflows rules, show a brief summary, and start it after confirmation.

## 2. Atomic building blocks

Combine **1 Role + 1 Action + 0..N Lenses** per node:

- **Roles**: `explorer` (`low`), `worker` (`medium`), `verifier` (`medium`), `planner` (`high`), `reviewer` (`high`), `migrator` (`xhigh`), `hard-case` (`max`)
- **Actions**: `/explore`, `/plan`, `/design`, `/implement`, `/verify`, `/review`, `/debug`, `/write`
- **Lenses**: `/first-principles`, `/options`, `/adversarial`, `/evidence`, `/minimal`, `/unslop`

## 3. Flexible Role → Model & Effort routing

Model mapping is data-driven via **`~/.t3/flow-models.json`** (initialized by `/flow-setup`, optionally overridden by `<project>/.t3/flow-models.json` and per-run `profile` / `presets` / `roleDefaults` / node `preset` / `effort` / `model`).

Resolution order (highest first):
1. Node override (`node.model`, or `node.preset` / `"instanceId/model"` shorthand, plus `node.effort`)
2. Project override (`<project>/.t3/flow-models.json`)
3. Global config (`~/.t3/flow-models.json`) for the active `profile` (`multi` default, or `claude`, `codex`, `antigravity`, `budget`, or any custom profile)
4. Built-in defaults below

Inside `dynamic-flow`, Claude nodes default to `ultracode: false` (to avoid nested double-orchestration) and can be opted into `ultracode: true` per node or run-wide during flow graph review.

### Built-in `multi` profile defaults

| Role | Default Actions | Preset | Provider / Model | Effort | Notes |
| --- | --- | --- | --- | --- | --- |
| `explorer` | `explore` | `helium` | `antigravity` / `gemini-helium` | `low` | Fast read-only search, logs, call paths |
| `worker` | `implement` | `astra` | `codex` / `gpt-6.3-astra` | `medium` | Routine scoped implementation; parallel edits use `workspace: "worktree"` |
| `verifier` | `verify`, `write` | `sonnet` | `claudeAgent` / `claude-sonnet-5-6` | `medium` | Real tests, builds, live checks, PR/change summaries |
| `planner` | `plan`, `design` | `opus` (`design`: `neon`) | `claudeAgent` / `claude-opus-5-6` (`antigravity` / `gemini-4-neon`) | `high` | Boundaries, interfaces, UI/UX structure, synthesis |
| `reviewer` | `review`, `debug` | `opus` (`debug`: `astra`) | `claudeAgent` / `claude-opus-5-6` (`codex` / `gpt-6.3-astra`) | `high` | Cross-provider from implementer in `multi`/`budget` (flips to `astra` if implementer was Claude) |
| `migrator` | heavy `implement` | `astra` | `codex` / `gpt-6.3-astra` | `xhigh` | 30+ min multi-file refactors & migrations |
| `hard-case` | deep `debug` / `plan` | `opus` | `claudeAgent` / `claude-opus-5-6` | `max` | Deepest reasoning: race conditions, deadlocks, formal invariants |

**Single-harness profiles** (`profile: "claude" | "codex" | "antigravity"`) keep all roles on one harness across its 5 effort levels (matching the installed local subagents); `profile: "budget"` routes to lighter models (`helium`, `sol`, `haiku`, `sonnet`). Effort is automatically translated & clamped per provider (`effort` for Claude, `reasoningEffort` for Codex, `thought_level` for Antigravity).

### Small tier: native harness role dispatch

When running **Small** inside Claude Code, Codex, or Antigravity:
- Keep the main session at everyday balanced effort (`medium`) for coordination and quick edits.
- Delegate focused subtasks by role name using the harness's native subagent tool (installed via `/flow-setup`):
  - **Claude Code** (`~/.claude/agents/<role>.md`): `Agent` with `subagent_type` = role name (automatically inherits model + applies role `effort` and read-only tool limits).
  - **Codex** (`~/.codex/agents/<role>.toml`): `spawn_agent` with `agent_type` = role name (automatically inherits model + applies `model_reasoning_effort`).
  - **Antigravity** (`~/.gemini/config/agents/<role>.md`): `invoke_subagent` with `TypeName` = role name (uses role `model` tier `flash`/`inherit`/`pro`; pass an explicit effort model variant such as `Gemini Helium (Low)` or `Gemini Neon (XHigh)` when finer thinking-level control helps).

### Complex or non-standard tasks: 3-Model Research Council

When a task is complex, architectural, ambiguous, or has no standard paradigm:
1. **Parallel Research & Proposal (`agents`, `mode: "parallel"`)**: run three independent `/explore` nodes with lenses `["first-principles", "options", "evidence"]` using the active profile's `council` presets (default `multi`: `opus`, `astra`, `neon` at `high` effort):
   - `preset: "opus"` (`claudeAgent` / `claude-opus-5-6`)
   - `preset: "astra"` (`codex` / `gpt-6.3-astra`)
   - `preset: "neon"` (`antigravity` / `gemini-4-neon`)
   Each writes its **full proposal to a durable file** in the run's artifact directory (never `/tmp`, and never pasted verbatim into `summary`—keep `summary` ≤ 4,000 chars and list the file path in `artifacts`). If the user wants the research committed, pass `artifactsDir` or copy into `docs/research/` in the repo.
2. **Synthesis (`plan` or `expand`)**: feed `inputsFrom: [...]` into `role: "planner"` (`opus` / `high` in `multi`) using `/plan` + `/first-principles` + `/options`. Instruct it to **read the artifact files directly from disk** rather than relying on inline summaries, synthesize agreements and trade-offs, and keep its own `summary` ≤ 4,000 chars.
3. **Human Gate (`ask`)**: pause for the user to pick/adjust the direction before writing code.

## 4. Run Medium (`delegate_task`)

For **Medium** tasks, keep orchestration lightweight in the current thread:

1. Check `~/.t3/flow-models.json` (and `<project>/.t3/flow-models.json` if present) for the active `profile`, presets, and role mappings, then show a compact preview before dispatching (unless the user already approved running directly):

```text
Dispatch: Medium (in-thread delegate_task · profile: multi)
1. planner   /plan       [opus · high]     scope boundaries & steps (+minimal)
2. worker    /implement  [astra · medium]  code change (parallel edits use isolation: "worktree")
3. verifier  /verify     [sonnet · medium] tests & live checks (+evidence) ∥ reviewer /review [opus · high] (+adversarial)
Proceed, or adjust any role/profile/model?
```

2. Call `orchestrator_capabilities` once per thread before the first `delegate_task`, and pass the resolved `providerInstanceId`, `model`, and provider-native effort option (`effort` / `reasoningEffort` / `thought_level`).
3. Use `isolation: "worktree"` for parallel code-editing children. Keep `reviewer` cross-provider from the implementer in `multi`/`budget` profiles.
4. Fix small review findings directly in the current thread instead of spawning another delegate; only spawn a new `delegate_task` for substantial fixes or fresh re-reviews.
5. On upstream refusal / safety-classifier / `safeguard` errors or empty output, **fail fast**: do not re-dispatch the same prompt verbatim—report the error and wait for prompt wording or model adjustment.

## 5. Preview and run Large (`dynamic-flow`)

Before calling `t3 workflow start`, always show a full dispatch graph preview so the user can approve, switch `profile`, tweak roles/models/efforts, or opt specific/all Claude nodes into `ultracode` in one reply:

```text
Dispatch: Large · T3 Durable Workflow (dynamic-flow · profile: multi) · Claude ultracode: off

Stage 1 · parallel [shared]
  ├─ explore-opus   [council · opus/high]  research & propose (+first-principles, +options, +evidence)
  ├─ explore-astra  [council · astra/high] research & propose (+first-principles, +options, +evidence)
  └─ explore-neon   [council · neon/high]  research & propose (+first-principles, +options, +evidence)
Stage 2 · expand [shared]
  └─ synthesize     [planner · opus/high]  /plan synthesize proposals & emit implementation stages (+first-principles)
⏸ Ask · approve direction & expanded stages (supports approve / approve-ultracode / stop)
Stage 3 · loop ≤ 2
  ├─ verify         [verifier · sonnet/med] run tests & checks (+evidence)
  ├─ review         [reviewer · opus/high]  cross-provider diff critique (+adversarial)
  └─ fix (on fail)  [worker · astra/med]    /implement fix blocking findings (+minimal)
Stage 4 · serial
  └─ write          [verifier · sonnet/med] PR / change summary (+unslop)

Launch as planned, or adjust profile/role/model (or enable ultracode on specific/all Claude nodes)?
```

1. If `~/.t3/workflows/dynamic-flow.ts` (or `$T3CODE_WORKFLOWS/dynamic-flow.ts`) or `~/.t3/flow-models.json` is missing or outdated, run `/flow-setup` first.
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
- `modelsConfigPath?`: override global model config path (defaults to `~/.t3/flow-models.json`)
- `profile?`: routing profile name (`"multi"` | `"claude"` | `"codex"` | `"antigravity"` | `"budget"` | custom)
- `presets?`: per-run custom preset map `{ [name]: { instanceId, model, defaultEffort?, options? } }`
- `roleDefaults?`: per-run role route overrides `{ [role]: { preset?, model?, effort?, crossProviderFallback? } }`
- `defaultUltracode?`: boolean (default `false`); enables Claude `ultracode` across all Claude nodes unless overridden per node
- `notifyThreadId?`: originating T3 thread id (get from `orchestrator_capabilities().parentThreadId`); links the run via `subject` and pushes callbacks back to this thread
- `notifyMode?`: `"gates"` (default: macOS desktop notification on every stage, thread push on approval gates, node failures/blockers, **milestone completions**, and run end) | `"stages"` (also push every stage completion to the thread) | `"off"`
- `desktopNotify?`: boolean (default `true`); macOS desktop notifications on stage/milestone completion, gates, failures/blockers, and end
- `stages`: ordered array of stage objects, each with `id` and `kind`:
  - `kind: "agents"`: `{ mode?: "serial" | "parallel", concurrency?, nodes: [{ id, action, role?, lenses?, task, inputsFrom?, preset?, effort?, model?, ultracode?, workspace?, baseRef?, startFromOrigin?, timeout? }] }`
  - `kind: "loop"`: `{ maxRounds?: number, checks: NodeSpec[], fix: NodeSpec }` — bounded `checks` → `fix` convergence loop while any check returns `needs_changes`
  - `kind: "milestone"`: `{ title?, summary?, nextTitle?, inputsFrom? }` — auto-copilot forward checkpoint: reports completed milestone nodes & artifacts back to `notifyThreadId` and immediately advances to the next stage
  - `kind: "expand"`: `{ planner: NodeSpec, confirm?: boolean, askTitle?, timeout? }` — planner returns `{ status, summary, nextStages }` where `nextStages` can emit any stage kind (`agents`, `loop`, `milestone`, `expand`, `ask`, defaulting to `agents` if `kind` is omitted; max nesting depth 3). Writes full plan to `<runDir>/plan-<stageId>.md` when `confirm !== false`; set `confirm: false` on subsequent milestones inside an already-approved auto-copilot roadmap
  - `kind: "ask"`: `{ title, choices?, inputsFrom?, timeout? }` — explicit human decision gate

### Handling `[dynamic-flow event]` callbacks

When `dynamic-flow` pushes an event back into this thread:
- `expand-approval` / `gate` / `node-failed` / `node-blocked`: read any referenced plan/artifact file (so nothing is truncated), present a concise summary + the exact choices to the user, and once they reply submit via the provided `t3 workflow signal ... --run <id> --wait <wait>` command. (`node-blocked` stays paused in place—once the blocker is resolved, `retry` resumes the same run without rebuilding it.)
- `node-refusal`: `dynamic-flow` has already fail-fast stopped the run on an upstream refusal/safeguard or silent empty-output failure to protect upstream accounts. Report the exact node, model, and refusal detail to the user—do **not** re-launch the same prompt verbatim until the triggering prompt/skill wording or model is changed.
- `milestone-done`: relay a concise milestone progress report (what landed + key artifacts) and confirm auto-copilot is advancing to the next milestone; do not stop the run or start extra work.
- `stage-done` / `run-ended`: relay a concise summary with artifact paths; do not start extra work unless asked.

### Prompt-budget & handoff hygiene

- T3 Code enforces a **120,000-character per-message limit**. `dynamic-flow` automatically spills any node `summary` > 4,000 chars into `artifactsDir` and enforces a hard 90,000-char brief cap, passing file paths to downstream nodes.
- Never instruct nodes to stuff multi-page proposals into `summary`, and never use `/tmp` for durable workflow handoffs (runs can pause for days and `/tmp` gets cleared).

After launching, report the run id and confirm that milestone updates, approval gates, blockers/failures, and completion will push directly back to this thread (with desktop notifications on each stage).
