# Large Tier (`dynamic-flow` Durable Workflow)

## 1. Preview & launch

Before calling `t3 workflow start`, read `~/.t3/flow-models.json` (and `<project>/.t3/flow-models.json` if present) so the preview shows the exact models/efforts resolved for each role under the active `profile`, while keeping the JSON payload itself **role-driven** (omit `preset`, `model`, and `effort` unless the user asks for an explicit override). Only prepend a 3-Model Research Council stage when the hard gate in [research-council.md](research-council.md) is met—standard implementation flows start directly at `plan` / `expand` or `implement`:

```text
Dispatch: Large · T3 Durable Workflow (dynamic-flow · profile: <active-profile>) · Claude ultracode: off

Stage 1 · expand [shared]
  └─ plan           [planner · <resolved model/high>]        /plan scope boundaries & emit milestone stages (+minimal)
⏸ Ask · approve plan & expanded stages (supports approve / approve-ultracode / stop)
Stage 2 · parallel [worktree]
  ├─ impl-a         [worker · <resolved model/medium>]       /implement module A (+minimal)
  └─ impl-b         [worker · <resolved model/medium>]       /implement module B (+minimal)
Stage 3 · loop ≤ 2
  ├─ verify         [verifier · <resolved model/medium>]     /verify run tests & checks (+evidence)
  ├─ review         [reviewer · <resolved model/high>]       /review cross-provider diff critique (+adversarial)
  └─ fix (on fail)  [worker · <resolved model/medium>]       /implement fix blocking findings (+minimal)
Stage 4 · milestone (auto-advance)
  └─ m1-done        report landed work & advance to next milestone
Stage 5 · serial
  └─ write          [verifier · <resolved model/medium>]     /write PR / change summary (+unslop)

Launch as planned, or adjust profile/role (or enable ultracode on specific/all Claude nodes)?
```

1. If `~/.t3/workflows/dynamic-flow.ts` (or `$T3CODE_WORKFLOWS/dynamic-flow.ts`) or `~/.t3/flow-models.json` is missing or outdated, run `/flow-setup` first.
2. Start the run with a unique `--key` (always pass `notifyThreadId` from `orchestrator_capabilities().parentThreadId`):

```sh
t3 workflow start dynamic-flow --key "<slug>-<timestamp>" --input '<json>'
```

3. After launching, report the run id and confirm that milestone updates, approval gates, downgrades/blockers/failures, and completion will push directly back to this thread (with desktop notifications on each stage).

## 2. Multi-milestone auto-copilot vs bounded `loop`

Keep these two concepts strictly separate:
- **Bounded `loop` (`verify/review <=> fix`, capped by `maxRounds`)**: strictly for **convergence** on a single milestone so QA cannot spin forever.
- **Milestone progression (`milestone` + per-milestone `agents`/`expand`/`loop`)**: **forward auto-copilot**, not a loop. Put an approved multi-milestone roadmap (e.g. M1a → M1b → M1c) into **one** `dynamic-flow` run:
  - Give each milestone its own implementation stage (or just-in-time `expand` with `confirm: false` to plan against the latest commits), its own bounded `loop` (`maxRounds: 2..3`), and a trailing `kind: "milestone"` stage.
  - A `milestone` stage pushes `[dynamic-flow event: milestone-done]` + desktop notification and **automatically advances** without stopping.
  - The run pauses for human input only on genuine blockers (`node-blocked` / `node-failed` → `retry / skip / stop` in place), exhausted `loop` rounds, or explicit product decisions (`ask` / confirmed `expand`).

## 3. Compact payload shape

Top-level fields accepted by `dynamic-flow`:
- `title`, `project` (absolute repo path), `goal`, `tags?`
- `skillsDir?` (default `~/.agents/skills`, fallback `~/.claude/skills`)
- `artifactsDir?` (default `~/.t3/flow-runs/<runId>`, never `/tmp`)
- `modelsConfigPath?` (default `~/.t3/flow-models.json`)
- `profile?` (`"multi"` | `"claude"` | `"codex"` | `"antigravity"` | `"budget"` | custom)
- `presets?`: `{ [name]: { instanceId, model, defaultEffort?, options? } }`
- `roleDefaults?`: `{ [role]: { preset?, model?, effort?, council?, crossProviderFallback? } }`
- `defaultUltracode?`: boolean (default `false`); enables Claude `ultracode` across Claude nodes unless overridden per node
- `safeguardMode?`: `"auto"` (default: auto-downgrade via `safeguardFallbacks` on a safeguard hit for that retry and the rest of the run) | `"preemptive"` (pre-apply `safeguardFallbacks` from run start; see [safeguard.md](safeguard.md))
- `notifyThreadId?` (from `orchestrator_capabilities().parentThreadId`)
- `notifyMode?`: `"gates"` (default: desktop notify every stage; thread push on gates, failures/blockers, downgrades, milestones, and end) | `"stages"` | `"off"`
- `desktopNotify?`: boolean (default `true`)
- `stages`: ordered array of `{ id, kind, ... }`:
  - `kind: "agents"`: `{ mode?: "serial" | "parallel", concurrency?, nodes: [{ id, action, role?, lenses?, task, inputsFrom?, councilSeat?, preset?, effort?, model?, ultracode?, workspace?, baseRef?, startFromOrigin?, timeout? }] }` — prefer `role` + `action` without `preset`/`effort`/`model` (multiple `role: "researcher"` nodes in one stage auto-map to seats 1..N of `roles.researcher.council`)
  - `kind: "loop"`: `{ maxRounds?: number, checks: NodeSpec[], fix: NodeSpec }`
  - `kind: "milestone"`: `{ title?, summary?, nextTitle?, inputsFrom? }`
  - `kind: "expand"`: `{ planner: NodeSpec, confirm?: boolean, askTitle?, timeout? }` — planner returns `{ status, summary, nextStages }` (any stage kind, default `agents`, max depth 3); writes `<runDir>/plan-<stageId>.md` when `confirm !== false`; set `confirm: false` on later milestones in an approved auto-copilot roadmap
  - `kind: "ask"`: `{ title, choices?, inputsFrom?, timeout? }`

## 4. Handling `[dynamic-flow event]` callbacks

- `expand-approval` / `gate` / `node-failed` / `node-blocked`: read any referenced plan/artifact file (so nothing is truncated), present a concise summary + exact choices to the user, then submit via the provided `t3 workflow signal ... --run <id> --wait <wait>` command. (`node-blocked` stays paused in place—`retry` resumes the same run.)
- `model-downgraded`: relay a concise 1–2 line notice that the run auto-downgraded via `safeguardFallbacks` and is continuing; do not stop the run or start extra work.
- `node-refusal`: `dynamic-flow` already fail-fast stopped the run (no remaining fallback, or the downgraded model also refused). Report exact node, model, and detail—do **not** re-launch the same prompt verbatim until wording or model changes.
- `milestone-done`: relay a concise milestone progress report (landed work + artifacts) and confirm auto-copilot is advancing; do not stop the run or start extra work.
- `stage-done` / `run-ended`: relay a concise summary with artifact paths; do not start extra work unless asked.

## 5. Prompt-budget & handoff hygiene

- T3 Code enforces a **120,000-character per-message limit**. `dynamic-flow` automatically spills any node `summary` > 4,000 chars into `artifactsDir` and enforces a hard 90,000-char brief cap, passing file paths downstream.
- Never instruct nodes to stuff multi-page proposals into `summary`, and never use `/tmp` for durable handoffs (runs can pause for days and `/tmp` gets cleared).
