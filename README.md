# skills

Personal **atomic** Agent Skills collection designed for **composability**, **unified cross-harness subagent roles**, and **T3 Code dynamic workflow scheduling**.

Every skill under `skills/` is a short, self-contained instruction block that works identically inline in a thread or dispatched inside a T3 Code agent / Durable Workflow step.

## Architecture

Three orthogonal layers plus one shared **Role** dispatch contract:

1. **Orchestration (`flow`, `flow-setup`)** — `flow` composes atomic skills onto 8 effort-tiered roles (`explorer`, `worker`, `verifier`, `planner`, `reviewer`, `migrator`, `researcher`, `hard-case`) and routes across three tiers: **Small** (inline + native harness subagent roles), **Medium** (in-thread `delegate_task` multi-model orchestration), and **Large** (T3 Durable Workflow `dynamic-flow`). Model presets, profiles (`multi`, `claude`, `codex`, `antigravity`, `budget`), and per-harness role overrides live in `~/.t3/flow-models.json` (optionally overridden per project in `.t3/flow-models.json`). `flow-setup` syncs the runner, model config, and all 8 subagent roles into Claude Code, Codex, and Antigravity in one command.
2. **Actions (`explore`, `research`, `plan`, `design`, `implement`, `verify`, `review`, `debug`, `write`)** — Single-responsibility verbs with clear I/O boundaries.
3. **Lenses (`first-principles`, `options`, `adversarial`, `evidence`, `minimal`, `unslop`)** — Ultra-short thinking and quality modifiers that stack cleanly onto any action (e.g., `plan + first-principles + options`, `review + adversarial`, `implement + minimal`).

## Unified Roles

| Role | Default Effort | Default `multi` Model | Scope & Job |
| --- | --- | --- | --- |
| `explorer` | `low` | `helium` (`gemini-helium`) | Read-only file search, log reading, call-path mapping |
| `worker` | `medium` | `astra` (`gpt-6.3-astra`) | Routine scoped feature implementation, fixes, tests |
| `verifier` | `medium` | `sonnet` (`claude-sonnet-5-6`) | Real tests, builds, live checks, pass/fail verdicts & summaries |
| `planner` | `high` | `opus` (`claude-opus-5-6`) / `design`: `neon` | Architecture boundaries, interfaces, UI/UX design, synthesis |
| `reviewer` | `high` | `opus` (auto-flips to `astra` if implementer was Claude) | Fresh-eyes read-only diff review & bug triage |
| `migrator` | `xhigh` | `astra` (`gpt-6.3-astra`) | 30+ min multi-file refactors & migrations |
| `researcher` | `xhigh` | 3-model council (`opus`, `astra`, `neon`) | Hardest 3-Model Research Council mode only: web + prior-art research (products, OSS, papers) & independent proposals |
| `hard-case` | `max` | `opus` (`claude-opus-5-6`) | Deepest reasoning: race conditions, deadlocks, formal invariants |

## Skills

| Group | Skill | Role |
| --- | --- | --- |
| Orchestration | [flow](skills/flow/SKILL.md) | Compose atomic skills onto shared roles, preview dispatch, run Small/Medium/Large flows |
| Orchestration | [flow-setup](skills/flow-setup/SKILL.md) | Sync `dynamic-flow.ts`, `~/.t3/flow-models.json`, and 8 subagent roles across Claude, Codex, and Antigravity |
| Actions | [explore](skills/explore/SKILL.md) | Read-only codebase & problem discovery with direct evidence |
| Actions | [research](skills/research/SKILL.md) | Deep web + codebase research (comparable products, OSS, specs, papers) & cited architectural proposal |
| Actions | [plan](skills/plan/SKILL.md) | Converge on outcome, boundaries, ordered verifiable steps, and parallel units |
| Actions | [design](skills/design/SKILL.md) | UI/UX hierarchy, interaction states, visual direction, and concrete prototypes |
| Actions | [implement](skills/implement/SKILL.md) | Execute scoped code changes cleanly with local verification |
| Actions | [verify](skills/verify/SKILL.md) | Prove behavior with real tests, builds, commands, or live UI/device checks |
| Actions | [review](skills/review/SKILL.md) | Fresh-eyes read-only critique for defects, regressions, and spec drift |
| Actions | [debug](skills/debug/SKILL.md) | Reproduce first, isolate root cause with evidence, fix minimally, pin test |
| Actions | [write](skills/write/SKILL.md) | Clear technical prose or minimal code-grounded visuals for humans |
| Actions | [agents-md](skills/agents-md/SKILL.md) | Initialize/iterate `AGENTS.md` and keep `CLAUDE.md -> AGENTS.md` symlinked |
| Lenses | [first-principles](skills/first-principles/SKILL.md) | Strip legacy assumptions and derive from irreducible constraints |
| Lenses | [options](skills/options/SKILL.md) | Compare 2–3 structurally distinct approaches with trade-offs and winning conditions |
| Lenses | [adversarial](skills/adversarial/SKILL.md) | Actively try to break a proposal, diff, or conclusion before accepting it |
| Lenses | [evidence](skills/evidence/SKILL.md) | Anchor every factual claim in inspected code or observed command output |
| Lenses | [minimal](skills/minimal/SKILL.md) | Subtract and reuse before adding; keep diffs small and reversible |
| Lenses | [unslop](skills/unslop/SKILL.md) | Tighten prose into concise, direct English or Chinese without filler, clichés, or buzzwords |
| MeoZ 数据 | [meoz](skills/meoz/SKILL.md) | 使用猫爪数据查询基础资料、日周月行情、集合竞价、情绪指标、财务、资金和龙虎榜等接口；按需求检索逐接口文档、执行查询、配置 API Key 或更新文档。分钟、常规分笔、逐笔及对应订阅由猫头鹰数据 Skill 提供。 |
| MeoZ 数据 | [meoz-market](skills/meoz-market/SKILL.md) | 使用猫头鹰数据的分钟、分笔、逐笔接口与实时订阅、文件下载能力，并从 t.meoz.cn 同步对应接口契约。 |

## Install

Install all skills globally via `npx skills`:

```bash
npx skills add . -g -y
```

Sync the T3 Durable Workflow runner (`~/.t3/workflows/dynamic-flow.ts`), flexible model config (`~/.t3/flow-models.json`), and all 8 subagent roles into Claude Code (`~/.claude/agents`), Codex (`~/.codex/agents`), and Antigravity (`~/.gemini/config/agents`):

```bash
node skills/flow-setup/scripts/sync-flow.mjs --all --check
```

Or invoke `/flow-setup` inside an agent session. To install project-scoped roles into a specific repo instead:

```bash
node skills/flow-setup/scripts/sync-flow.mjs --roles --project /path/to/repo
```

## Layout

```text
skills/<name>/SKILL.md                   # atomic published skills
skills/flow-setup/assets/dynamic-flow.ts # T3 Durable Workflow dynamic runner
skills/flow-setup/assets/flow-models.json # default presets, profiles, and harness role overrides
skills/flow-setup/assets/roles.json      # single source of truth for the 8 shared subagent roles
skills/flow-setup/scripts/sync-flow.mjs  # cross-harness sync script (Claude, Codex, Antigravity, T3)
.claude-plugin/marketplace.json          # Claude plugin groups
skills.sh.json                           # skills.sh groups
```
