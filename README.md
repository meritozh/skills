# skills

Personal **atomic** Agent Skills collection designed for **composability** and **T3 Code dynamic workflow scheduling**.

Every skill under `skills/` is a short, self-contained instruction block that works identically inline in a thread or dispatched inside a T3 Code agent / Durable Workflow step.

## Architecture

Three orthogonal layers:

1. **Orchestration (`flow`, `flow-setup`)** — `flow` dynamically composes atomic skills into a runnable execution graph, previews the dispatch plan, and runs it either inline/delegated (small tasks) or via the T3 Durable Workflow (`dynamic-flow`); `flow-setup` installs/updates the bundled runner ([`skills/flow-setup/assets/dynamic-flow.ts`](skills/flow-setup/assets/dynamic-flow.ts)) into `~/.t3/workflows/`. For complex or non-standard tasks, `flow` fans out a 3-model research council (`claude-opus-5-5`, `gpt-6.3-astra`, `gemini-4-carbon`) and synthesizes their proposals with `claude-opus-5-5`.
2. **Actions (`explore`, `plan`, `design`, `implement`, `verify`, `review`, `debug`, `write`)** — Single-responsibility verbs with clear I/O boundaries and lightweight default model routing.
3. **Lenses (`first-principles`, `options`, `adversarial`, `evidence`, `minimal`, `unslop`)** — Ultra-short thinking and quality modifiers that stack cleanly onto any action (e.g., `plan + first-principles + options`, `review + adversarial`, `implement + minimal`).

## Skills

| Group | Skill | Role |
| --- | --- | --- |
| Orchestration | [flow](skills/flow/SKILL.md) | Compose atomic skills, preview dispatch, run via T3 Durable Workflows (`dynamic-flow`) |
| Orchestration | [flow-setup](skills/flow-setup/SKILL.md) | Install or update `dynamic-flow.ts` into `~/.t3/workflows/` and verify T3 readiness |
| Actions | [explore](skills/explore/SKILL.md) | Read-only codebase & problem discovery with direct evidence |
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
| Lenses | [unslop](skills/unslop/SKILL.md) | Remove AI filler, clichés, and buzzwords in English and Chinese |
| MeoZ 数据 | [meoz](skills/meoz/SKILL.md) | 使用猫爪数据查询基础资料、日周月行情、集合竞价、情绪指标、财务、资金和龙虎榜等接口；按需求检索逐接口文档、执行查询、配置 API Key 或更新文档。分钟、常规分笔、逐笔及对应订阅由猫头鹰数据 Skill 提供。 |
| MeoZ 数据 | [meoz-market](skills/meoz-market/SKILL.md) | 使用猫头鹰数据的分钟、分笔、逐笔接口与实时订阅、文件下载能力，并从 t.meoz.cn 同步对应接口契约。 |

## Install

Install all skills globally via `npx skills`:

```bash
npx skills add . -g -y
```

To enable the bundled T3 Durable Workflow runner, invoke `/flow-setup` in an agent session, or copy manually:

```bash
mkdir -p ~/.t3/workflows
cp skills/flow-setup/assets/dynamic-flow.ts ~/.t3/workflows/dynamic-flow.ts
```

## Layout

```text
skills/<name>/SKILL.md                   # atomic published skills
skills/flow-setup/assets/dynamic-flow.ts # T3 Durable Workflow dynamic runner
.claude-plugin/marketplace.json          # Claude plugin groups
skills.sh.json                           # skills.sh groups
```
