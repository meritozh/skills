---
name: architecture-review
description: "Review a codebase's architecture across the whole project against golden rules of good design: the universal rules the project skill writes into AGENTS.md (no spaghetti control flow, clear one-way layering, deep modules, effects at the edges, defend only the real case), the repo's own Project rules, and each subsystem's domain rules (reads apart from writes in data processing, one writer per table in a service, one owner per state in a UI client, a small surface in a library). Judged by reading, then for extensibility (where the next likely changes land) and explainability (whether the code answers a newcomer's questions). Lists each guard, fallback, retry, or compatibility path that no one reaches, for removal. Writes a self-contained HTML report outside docs/ with ranked directions: a refactor or a direction goes to shape. Use for a periodic whole-codebase review, or to find over-defense and over-design (过度防御, 过度设计). Not for a diff, a PR, or debugging."
disable-model-invocation: true
---

# Architecture review

User-invoked only: follow this skill only when the user ran `/architecture-review`. Do not invoke it yourself.

Review the repositories the user names, read-only, against rules of good design, judged in the codebase's own names. A diff or a PR is `diff-review`, a bug is `code-bugfix`, and the direction the user picks from this review goes to `shape`.

## Rules

- **The rules come from three places:** the universal rules in [references/architecture.md](references/architecture.md), which `project` writes into `AGENTS.md` as `### Architecture`; the domain rules in [references/rules.md](references/rules.md) for each kind of subsystem found; and the repo's own `### Project rules` and design notes. When they disagree, the repo's rule wins, then the domain's *Not a break here*, then the universal rule, and the report says so. A style none of the three states is `taste`, listed at the end, outside the ranking.
- **No rule is a metric.** A finding is a rule, a place with file and line, what the code does there now, what the rule would have it look like here, and a direction. A number in the report points at where to read, never at a verdict.
- **Read-only.** The review changes nothing in the repo, `.gitignore` included. Run files go in `.scratch/architecture-review/<slug>/` when `.scratch/` is already ignored ([references/scratch.md](references/scratch.md)), else in `${TMPDIR:-/tmp}/<date>-<repo>-architecture-review/`. Delete them at the end.
- **Pin what you read:** each repo's branch, full commit, and whether the tree was dirty. Say which modules were read closely and which were skimmed.
- **Not a finding:** a bend with a stated reason; a shape under the domain's *Not a break here*; "this module is complex"; a defense for a case the project has (data an older release wrote, a deletion path, input from outside, a platform it ships on).

## The review

1. **Claims and entry points.** Each design promise the README, `AGENTS.md`, and `docs/` make, in one line, marked `written` with its file and line; each claim the structure implies, marked `inferred`. A broken claim ranks above a broken universal rule. List the real entry points ([references/tools.md](references/tools.md)).
2. **Domains.** Name the kind of system each subsystem is: a multi-feature product or plugin host, a library or SDK, data processing, a service with storage, a UI client, a CLI or tool. That picks its section of [references/rules.md](references/rules.md). For a domain the file lacks, write its rules in the report's method section.
3. **Reading.** The whole codebase at module and import level; function by function where a break costs most: the entry paths, the core every feature passes through, the code that changes most, and whatever a claim names. With subagents, one per subsystem does the wide reading. Its brief starts with `Read <absolute path of this skill's directory>/references/worker.md before anything else.`, names its paths and a report file, and asks for the places worth reading closely. The judgment stays here.
4. **Each rule, per subsystem:** **holds**, **bends** (exceptions exist, each with a reason you can state), or **broken** (breaking it is the norm here, or one break sits on a central path).
5. **Defenses.** For every guard, catch, fallback, retry, option, compatibility path, and platform branch on the paths read closely (pointers in [references/tools.md](references/tools.md)), find who reaches the case it answers: the caller or entry point, the user action, the platform, the older data; or `none found`, with where you looked ([principles/defend-the-real-case.md](principles/defend-the-real-case.md)). When nothing states the platforms the project ships on, say so and treat a platform branch as reached.
6. **Extensibility.** The two or three changes each subsystem is most likely to face next, from the capabilities `docs/README.md` lists without a page, open issues, and what recent commits keep changing. For each: where it would land today, which rule breaks stand in its way, and what to change first so it becomes one module's business.
7. **Explainability.** The two or three questions a newcomer asks (where is X decided, what happens when Y fails). Follow each from its entry point: do the names, layers, and interfaces answer it, or does it take reading implementations across modules?

## Findings

Each finding takes one direction. When more than one fits: Delete, then Merge, then the rest.

| Direction | When |
| --- | --- |
| Delete | A pass-through, an abstraction with one use, generality nothing composes, or a defense for a case no one reaches |
| Lower | A real case answered by a mechanism (a retry, a fallback, a compatibility path) where a refusal, a narrower path, or a known limit holds |
| Straighten | Control flow hides what happens |
| Split | One module or function does two jobs |
| Move | Code sits in the wrong layer, or away from the data it changes |
| Merge | Two shallow modules are always used together, or one only passes through to the other |
| Invert | A dependency points outward |
| Pin | A fact has several writers, or an error has several handlers |
| Leave | The break is in cold code, or fixing it costs more than it saves |

```
F2  The nightly load reads and writes orders in one pass
Rule:       Reads apart from writes (data processing); one owner per piece of state (AGENTS.md)
Where:      jobs/nightly/load_orders.py:40-180
Now:        the scan that reads orders stamps last_seen on each row as it goes;
            the loader queries orders_daily to choose insert or update
Here:       the scan yields rows and changes nothing; the transform is pure;
            the load writes orders_daily idempotently and is the only job that does
Direction:  split, pin
Check:      re-read jobs/nightly: the read stage has no write; orders_daily has one writer
```

The check is a re-read of the same place after the change, not a measurement. A rule broken in many places also gets `Encode: <check>`: a lint, a test, or a CI check.

A defense judged Delete or Lower is a row, not a finding, with an id (`D1`, `D2`, ...). Delete rows come first:

```
D1  src/store/open.ts:18  checks that dbPath is not empty, and falls back to ./data.db
Guards:     an empty database path
Reached by: none found: the only caller (src/main.ts:9) passes config.dbPath,
            which the config schema requires to be non-empty (src/config/schema.ts:14)
Direction:  delete

D4  src/config/load.ts:52  falls back to the defaults when the config file is not valid JSON
Guards:     a config file that does not parse
Reached by: a user editing the file by hand, as README.md:40 tells them to;
            the fallback hides their typo and runs with settings they did not choose
Direction:  lower to a refusal: stop with the parse error and the file's path
```

Rank the directions by what the next likely change needs, then by how central the break is, then how widespread, then what must land first. The defenses table is one item in the ranking. The ranking is an order, not a plan: no dates, owners, estimates, or phases. The review names the direction, not the interface.

## Report

Write one self-contained HTML file: inline CSS, no external fonts or scripts. Give each finding an id (`F1`, `F2`, ...), linked from the summary and the ranked list. Long code excerpts go in `<details>`.

Match the section structure below. Subsection titles name this codebase.

1. **执行摘要**
   - 规则核对表: rules as rows, subsystems as columns; each cell holds, bends, or broken, with the finding id.
   - 扩展性与可解释性一句话: for each subsystem that matters, one line on how it takes its next change and one on whether a reader can explain it.
   - 最优先事项: the first findings, each with its rule, direction, and check.
   - 可删除的防御: the count of Delete and Lower rows, and the first three.
2. **项目全景**
   - 产品目标与当前能力.
   - 子系统与所属领域: each subsystem's domain and the evidence for it.
   - 声明的分层与实际依赖: written and inferred claims beside the dependencies actually found.
   - 代码规模与精读范围: what was read closely and what skimmed, and any size or change count with what it counts.
3. **规则逐条核对.** One part per rule that applies: where it holds, where it bends and why, where it is broken, with file and line.
4. **可删除的防御.** The D rows as one table: id, place, what it guards, who reaches it (or `none found`, with where it was looked for), and direction. Below it, one line per kind of defense kept because the project has its case, such as "reads of the v1 library format: release, users have v1 libraries", so the reader sees it was checked. When the platforms the project ships on are not written down, say so here.
5. **扩展性与可解释性**
   - 下一步改动会落在哪: each likely change, where it lands today, what stands in its way, and what to change first.
   - 代码能否自己解释: each reader's question, how the code answers it today, and what would make it answer by itself.
6. **子系统详评.** One part per subsystem: its domain, the rules that matter most to it, the judgment, and its findings.
7. **改进方向排序.** Each item with its finding ids, rule, direction, check, and any `Encode:` proposal, in rank order.
8. **未采纳的 taste.** Styles the reviewer would prefer that no rule states, for the user to adopt or ignore.
9. **方法与证据.** The commit read, the rules used and where each came from (including whether the repo's `AGENTS.md` carries the universal rules), and the claims list.

Skip a subsection only when it does not apply, and say why.

Save it outside the repo: `$TMPDIR`, else `/tmp`, else `%TEMP%` on Windows, file `<date>-<repo>-architecture-review.html`, or a path the user names that is not under `docs/`. Do not add it to the repo. Open it (`open` on macOS, `xdg-open` on Linux, `start` on Windows) and give the absolute path. Then delete `<run>`, unless the user asks to keep it.
