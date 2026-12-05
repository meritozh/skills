# skills

Personal Agent Skills collection. Every skill is written and maintained here, under `skills/`. One command installs the whole set.

## Lifecycle

An idea becomes a feature in four moves. Each writes one thing, and the next reads it.

| When | Skill | Writes |
| --- | --- | --- |
| Set the repo's rules and what it is, then record each new standing rule as it comes up | `project` | `AGENTS.md` |
| Turn an idea into a product doc page and a build plan | `shape` | `docs/guide/<topic>.md`, a line in `docs/README.md`, and `.scratch/shape/<slug>.md` |
| Design, polish, or review a screen, and keep the project's design spec | `ui-design` | `docs/design/DESIGN.md`, `docs/design/<task>.md`, and the UI code |
| Battle the plan before it is built (you run it) | `batman` | fixes handed back to `shape` |
| Build the plan, step by step | `go-work` | one commit per step |
| Review the diff before merge (you run it) | `diff-review` | round files under `.scratch/diff-review/` |
| Write and open the PR | `pr` | the PR; the plan is deleted |

`docs/` is the product's documentation, written for its users and publishable as it is: `docs/README.md` says what the product is and lists what it can do, and `docs/guide/<topic>.md` says how to do each task. `shape` writes a feature's page before its code, on the feature's branch, so the default branch only ever documents what works. Everything about the build (the plan, its steps, review rounds) lives under `.scratch/` and is never committed.

Every skill is written once, for any model: it says what to produce, the format other skills read, and the rules that are yours, and leaves the method to the model. In T3 Code, `/rpi` turns on model routing for the session. After it, each skill's work goes to the model that suits what it produces, through T3's `delegate_task`: talk, decisions, and docs stay in your session, code (`go-work`, `code-bugfix`, fixes from a review) goes to sol, judgments (`diff-review`, the prosecutor of `batman`) go to astra, and candidates to choose from go to opus. `rpi` runs no step itself: you still run each skill, and without `/rpi` each one runs in the session you are in.

Beside the lifecycle: `prototype` answers a design question with throwaway code, `architect` and `arena` shape a change that has no plan, `code-bugfix` fixes a bug, `architecture-review` reviews the whole codebase, `technical-writing` (with `unslop`) rewrites a doc so it reads right, and `show-me` draws the smallest visual that makes a point.

<!-- skills-index:start -->

## Skills

| Skill | Description |
| --- | --- |
| [architect](skills/architect/SKILL.md) | Design the shape of a non-trivial change before writing code: trace every part of the system it touches, sketch two different shapes as real types, signatures, and module boundaries, pick the one where each piece of state has one owner, each task has one way to do it, and callers need to know least, then write that skeleton and stay with the implementation, redesigning instead of patching when workarounds repeat. Use when the user runs /architect or asks to architect or design a change before coding (先设计再写, 设计一下结构). Not for a feature with a shape plan (shape, go-work), a large or contested design (arena), a question that has to be felt (prototype), or a whole-codebase review (architecture-review). |
| [architecture-review](skills/architecture-review/SKILL.md) | Review a codebase's architecture across the whole project against golden rules of good design: the universal rules the project skill writes into AGENTS.md (no spaghetti control flow, clear one-way layering, deep modules, effects at the edges, defend only the real case), the repo's own Project rules, and each subsystem's domain rules (reads apart from writes in data processing, one writer per table in a service, one owner per state in a UI client, a small surface in a library). Judged by reading, then for extensibility (where the next likely changes land) and explainability (whether the code answers a newcomer's questions). Lists each guard, fallback, retry, or compatibility path that no one reaches, for removal. Writes a self-contained HTML report outside docs/ with ranked directions: a refactor or a direction goes to shape. Use for a periodic whole-codebase review, or to find over-defense and over-design (过度防御, 过度设计). Not for a diff, a PR, or debugging. |
| [arena](skills/arena/SKILL.md) | Run several independent candidates at the same task in parallel, each in its own worktree or directory, then judge them against a rubric fixed before any of them started, with a cross-judge from another model family when the harness has one; pick the strongest as the base, graft the best parts of the others into it by hand, and verify the result. Use when the user runs /arena or asks to throw a task into the arena, or when one attempt at a non-trivial artifact (a design, an interface, an algorithm, a document) would lock in the wrong shape. Costs one agent per candidate plus a judge. Not for a small change, a bug (code-bugfix), or a design one sketch can settle (architect). |
| [batman](skills/batman/SKILL.md) | Battle a shape plan before anyone builds from it: its approach, the abstractions it defines, and whether its interface code and steps hold against the code as it is and the doc page it serves. Batman reads only what is written and raises objections that each quote a plan line and the code or doc line it conflicts with, or name what the plan leaves out. No stress tests, no imagined scenarios. The author refutes or fixes each with a citation, the user rules on the rest, and the fixes go back to shape. User-invoked only: use when the user runs /batman (battle 一下, 挑刺, 严格审这个方案). Not for a doc page's wording, a diff (diff-review), or the whole codebase (architecture-review). |
| [code-bugfix](skills/code-bugfix/SKILL.md) | Finds the root cause with a tight red loop before any fix. Use when something errors, crashes, regresses, is slow, or used to work. Not for a diff review, a whole-codebase architecture review, or new features. |
| [diff-review](skills/diff-review/SKILL.md) | Reviews only the diff: a PR, uncommitted changes, or a change since a fixed point. Standards against the repo and a smell baseline, spec against the originating issue. User-invoked only: use when the user runs /diff-review on a diff before merge. Not for a whole-codebase review, root-cause debugging, shipping, or prose. |
| [go-work](skills/go-work/SKILL.md) | Build what a shape plan says, step by step: read .scratch/shape/<slug>.md once, branch and commit the doc page, land each step as one commit whose subject starts with step <n>, run that step's check, and stop at the first step that cannot be done as written. Builds the plan and nothing more: no extension, no extra tests, no refactor the plan does not name. Resumes from git log. Use when the user asks to build, implement, continue, or resume a feature that has a plan (开始实现, 继续做, 按计划做). Not for code with no plan, or for changing the plan, which is shape. |
| [meoz](skills/meoz/SKILL.md) | 使用猫爪数据查询基础资料、日周月行情、集合竞价、情绪指标、财务、资金和龙虎榜等接口；按需求检索逐接口文档、执行查询、配置 API Key 或更新文档。分钟、常规分笔、逐笔及对应订阅由猫头鹰数据 Skill 提供。 |
| [meoz-market](skills/meoz-market/SKILL.md) | 使用猫头鹰数据的分钟、分笔、逐笔接口与实时订阅、文件下载能力，并从 t.meoz.cn 同步对应接口契约。 |
| [pr](skills/pr/SKILL.md) | Write a pull request's title and body from its diff: a Summary with the doc page it lands and a short sketch of what changed, Evidence from checks actually run, and Merge Danger as a one-way or two-way door. Opens or updates the PR only when asked, and deletes the shape plan once the PR is open. Use when the user asks to write or update a PR description, or to open a PR for the current branch (写 PR, 开 PR, PR 描述). Not for reviewing a diff (diff-review) or building the change (go-work). |
| [project](skills/project/SKILL.md) | Keep this repo's AGENTS.md, with CLAUDE.md as a symlink to it: the commands, layout, and gotchas an agent cannot learn quickly from the code, built-in principles for project status, docs, commits, cleanup, and architecture, and the project's own rules. Run the full setup when the user asks to set up or refresh the repo's agent rules (初始化项目规范, 更新 AGENTS.md). Also use it, briefly, when the user states a standing rule or preference for the whole repo mid-work (以后都…, 这个项目一律…, 我们不用…): record it in one line, unless AGENTS.md already says it. Not for a choice that holds only for the current task, how a feature behaves, a personal preference, or a long-range goal. |
| [prototype](skills/prototype/SKILL.md) | Build throwaway code that answers one design question: a single self-contained HTML file that pushes a state model or business logic through the cases that are hard to reason about on paper, or several structurally different UI variants on one route, switched by a ?variant= param and a floating bar. Records the verdict and keeps the prototype on a throwaway branch, out of the main line. Use when the user wants to check whether a state model or logic holds up, or to see what a UI could look like before committing to it (做个原型, 试一下这个状态机, 出几版界面看看). Not for production code, a shaped feature (shape, go-work), or a screen's visual design (ui-design). |
| [rpi](skills/rpi/SKILL.md) | Turn on model routing for this T3 Code session: after it, the work of every skill goes to the model that suits what the work produces, through T3's delegate_task. Talk, decisions, and docs stay in this session; code (go-work, code-bugfix, fixes from a review) goes to sol; judgments (diff-review, batman's prosecutor, a reviewer) go to astra; candidates to choose from go to opus. Holds the table of models, how to brief each one, and how to check what comes back. It runs no step and changes no skill: the user still runs each skill. User-invoked only: use when the user runs /rpi in T3 Code. |
| [shape](skills/shape/SKILL.md) | Turn an idea into something a builder can land: the product doc page for the feature, written in docs/guide/ as if the feature already exists, and a build plan in .scratch/shape/<slug>.md with the modules, the interface code, and at most six steps. Reads the code first, asks one question at most (the scope), and decides the rest itself. A goal bigger than one feature becomes a list of features in docs/README.md, each shaped on its own. Use when the user wants the project to do something new or different and nothing is written yet (做个功能, 加一个, 改成, 目标是). Not for a bug (code-bugfix), a screen's look (ui-design), or building (go-work). |
| [show-me](skills/show-me/SKILL.md) | Show the current topic, or a topic another skill hands over, with the smallest visual that makes the point: pseudocode, a call tree, a component tree, a file tree, a Mermaid diagram, a diff-shaped sketch of what changes, or one focused HTML page when Markdown cannot carry it. Every name in the visual is read from the code, not recalled. Use when the user asks to show, draw, diagram, or visualize how code, a flow, a structure, or a change fits together (画个图, 给我看看, 可视化, 怎么串起来的), and when another skill such as pr or architect needs a visual. Not for typesetting a document, charting data, or designing a screen (ui-design). |
| [technical-writing](skills/technical-writing/SKILL.md) | Write or rewrite a technical doc so a tired engineer understands it on the first read: one Diátaxis mode per doc, sentences to the reader in the Google developer style, one instruction per sentence (STE), no sentence open to two readings (Global English), then unslop. Knows the docs this collection writes (the product docs under docs/, AGENTS.md, PR body, commit message), the mode of each, and that none of them is a meeting record or a roadmap. Keeps every anchor a skill reads. Use when the user asks to write, rewrite, or review a doc, README, RFC, PR description, or commit message for clarity (改写文档, 写清楚, 文档太乱), and from the skills that write docs (shape, ui-design, pr) before a doc leaves them. Not for product UI copy, or for deciding what a doc says, which is the skill that owns it. |
| [ui-design](skills/ui-design/SKILL.md) | Design, refine, and review the user interface of websites, apps, dashboards, and components: a one-line visual north star, three directions compared side by side on request, conflicts between design docs and code, real-browser screenshots checked by a script, and one independent visual and UX review. Working files go to .scratch/ui-design/<task>/; design docs, the design spec, and confirmed mockups go to docs/design/. Use when the user wants a new screen or page designed, an existing UI polished or reworked, design directions compared, a screenshot rebuilt, the project's design spec sorted out, or a UI reviewed (设计界面, 改版, 优化 UI, 比较设计方向, 截图还原, 设计规范, UI 评审, DESIGN.md). Not for business logic, APIs, code tidying with no visible change, a fully specified small edit (copy, a count, removing a named element, reusing an existing style), how a feature behaves (shape), or a broken render (code-bugfix). |
| [unslop](skills/unslop/SKILL.md) | Cut AI tells from a piece of writing, by a numbered catalog of patterns: AI vocabulary, filler, hedges, forced threes, dashes, bold labels, metaphor nouns, chatbot phrases, and the Chinese equivalents (值得注意的是, 赋能, 闭环, 不仅…更…). Keeps the meaning and the tone, and leaves code, paths, and quoted text alone. Use when the user asks to unslop or de-AI a text (去 AI 味, 去掉套话), and from technical-writing, which runs it on every doc it touches. Not for choosing a doc's structure or mode, which is technical-writing. |

_Generated by `node scripts/cli.mjs sync`. Do not edit this table by hand._

<!-- skills-index:end -->

## Install

From a checkout:

```bash
npx skills add . -g -y
```

Or:

```bash
node scripts/cli.mjs install
```

That installs every skill under `skills/` into the shared `~/.agents/skills` store (Claude Code, Codex, and Cursor get agent-specific links). Grok reads that store already.

## Add a skill

Create `skills/<name>/SKILL.md` with `name` and `description` frontmatter; `name` matches the directory. Every directory in `skills/` is in the collection. Add the name to a group in `catalog.json` `groupings`, then run `node scripts/cli.mjs sync`. Use `/catalog` in an agent session for the full workflow.

## Share a file between skills

Each skill installs on its own, so a file several skills need is copied into each of them. Keep the one source in `shared/<path>`, list the skills in `catalog.json` `shared`, and run:

```bash
node scripts/cli.mjs sync
node scripts/cli.mjs status
```

`sync` copies the shared files to `skills/<skill>/<path>` and regenerates the README index and group configs. `status` marks a copy that drifted from its source, and `install` refuses until it matches.

## Layout

```
catalog.json                 # agents, groupings, and shared files
skills/<name>/               # the published collection
shared/<path>                # one source for a file several skills carry
.claude-plugin/marketplace.json  # CLI groups (generated)
skills.sh.json               # skills.sh groups (generated)
.agents/skills/catalog/      # repo-local meta skill
scripts/cli.mjs              # sync | status | install
```

`catalog.json` fields: `global` (must be true), `agents` (passed to `npx skills add`), `notGrouped`, `groupings[]` with `name`, `title`, `description`, and `skills`, and `shared[]` with `path` (relative to a skill, and to `shared/`) and `skills` (names that get a copy).

Some skills adapt work from other projects and keep its license in their own directory. See `NOTICE.md`.
