---
name: flow
description: "Dynamic workflow orchestrator on T3 Code: compose atomic action skills (explore, research, plan, design, implement, verify, review, debug, write) and thinking lenses (first-principles, options, adversarial, evidence, minimal, unslop) onto shared effort-tiered roles (explorer, worker, verifier, planner, reviewer, migrator, researcher, hard-case), route across Small (inline + harness subagents), Medium (delegate_task), and Large (dynamic-flow) tiers with flexible profile/model mapping, preview the dispatch graph, and execute cleanly. Use when orchestrating multi-step, multi-model, or parallel work in T3 Code."
---

# Flow

Compose atomic skills into a **role-driven** execution graph across Small, Medium, and Large tiers. Never hardcode specific model names in dispatch plans—route by **role** and resolve models/efforts from `~/.t3/flow-models.json` (plus `<project>/.t3/flow-models.json` if present).

## 1. Decision tree (evaluate top-down)

1. **Claude `ultracode` passthrough**: if the main session has Claude `ultracode` enabled, **stop**—do not run `/flow` (`delegate_task` or `dynamic-flow`); hand execution completely to Claude Agent.
2. **Out-of-band (triggers & watchers)**: if the task is schedule/event-driven (`every`, `daily`, `webhook`, `issues.opened`, `pullRequests.*`, `within`), author a dedicated `~/.t3/workflows/<name>.ts`, summarize it, and start after confirmation.
3. **Large (`dynamic-flow`)** — pick **only** if ≥1 hard trigger holds (full dispatch preview):
   - User wants walk-away / unattended / restart-durable execution or desktop notifications
   - Roadmap has **≥2 sequential milestones** (multi-milestone auto-copilot)
   - Task needs an **unattended multi-round** `verify/review → fix` loop (a single interactive review-fix pass stays in Medium)
   - **3-Model Research Council** is warranted: unresolved architectural trade-offs requiring live web research into comparable products/OSS/papers, or the user explicitly asks for multi-model research (**never** use `researcher` when the design is already clear)
4. **Small (inline + native subagents)** — pick if the task is **single-module / 1–2 steps** and needs neither cross-provider review nor parallel `worktree` isolation (1-line plan & start, no preview).
5. **Medium (`delegate_task`)** — default for all other scoped 2–4 step `/flow` tasks needing cross-provider roles or 2–3 parallel `worktree` units finished interactively in one session (compact 3–5 line preview).

## 2. Building blocks & role routing

Combine **1 Role + 1 Action + 0..N Lenses** per node:
- **Actions**: `/explore`, `/research`, `/plan`, `/design`, `/implement`, `/verify`, `/review`, `/debug`, `/write`
- **Lenses**: `/first-principles`, `/options`, `/adversarial`, `/evidence`, `/minimal`, `/unslop`

| Role | Default Actions | Effort | Scope & routing behavior |
| --- | --- | --- | --- |
| `explorer` | `explore` | `low` | Fast read-only codebase search, logs, call-path mapping |
| `worker` | `implement` | `medium` | Routine scoped coding & tests (parallel edits use `worktree`) |
| `verifier` | `verify`, `write` | `medium` | Real tests, builds, live checks, verdicts, PR/change summaries |
| `planner` | `plan`, `design` | `high` | Boundaries, interfaces, UI/UX structure, proposal synthesis |
| `reviewer` | `review`, `debug` | `high` | Read-only critique & triage; auto-flips via `crossProviderFallback` |
| `migrator` | heavy `implement` | `xhigh` | 30+ min multi-file refactors & API/schema migrations |
| `researcher` | `research` | `xhigh` | **3-Model Research Council only**: web + codebase prior-art research across 3 `roles.researcher.council` seats |
| `hard-case` | deep `debug` / `plan` | `max` | Deepest reasoning: race conditions, deadlocks, formal invariants |

**Config resolution (highest first):** explicit user/node override → `<project>/.t3/flow-models.json` → `~/.t3/flow-models.json` (active `profile`: `multi` default, `claude`, `codex`, `antigravity`, `budget`, or custom) → `dynamic-flow.ts` defaults. Effort translates & clamps automatically per provider (`effort` / `reasoningEffort` / `thought_level`). Inside `dynamic-flow`, Claude nodes default to `ultracode: false`. Never auto-schedule `carbon` (`gemini-4-carbon`) or `fable` (`claude-fable-*`)—only use them when the user explicitly requests them.

## 3. Small tier (inline — no extra files needed)

Keep the main session at balanced effort (`medium`) and delegate focused subtasks by role using the native subagent tool (installed via `/flow-setup`; never invoke `researcher` for Small tasks):
- **Claude Code** (`~/.claude/agents/<role>.md`): `Agent` with `subagent_type` = role name.
- **Codex** (`~/.codex/agents/<role>.toml`): `spawn_agent` with `agent_type` = role name.
- **Antigravity** (`~/.gemini/config/agents/<role>.md`): `invoke_subagent` with `TypeName` = role name.

## 4. Load the matching reference on demand

Read **only** the reference file(s) matching the selected branch before previewing or dispatching:

- **Medium (`delegate_task`)** → [references/medium-delegate.md](references/medium-delegate.md)
- **Large (`dynamic-flow` payload, milestones, `[dynamic-flow event]` callbacks)** → [references/large-workflow.md](references/large-workflow.md)
- **3-Model Research Council (only when its hard gate in §1 holds)** → [references/research-council.md](references/research-council.md)
- **Strict safeguard risk or refusal (`claude-opus-5-6` → `claude-opus-5-5`)** → [references/safeguard.md](references/safeguard.md)
