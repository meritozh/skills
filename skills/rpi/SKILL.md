---
name: rpi
description: "Land features from the first talk to the PR in T3 Code, conducted by the user's own Claude session, with sol child agents (via delegate_task) as builders. The flow: a goal (polaris, to-features) or a feature doc (feature-new or feature-iterate), ui-design for a feature with screens, a spec of six steps at most (to-implement-spec), a doc gate where the user reviews the docs or runs /batman, the build (sol, go-work), a code gate where the user reviews the diff or runs /diff-review, then the PR. A parity route brings back behavior that already exists (an older version, a report, another app) from one table, with no feature doc or spec. The run never starts batman or diff-review itself. Budgets are counted; when one runs out, the run ships what works. The user decides scope, reviews at the two gates, and approves the PR; the conductor moves the rest. Use when the user runs /rpi in T3 Code. Not outside T3 Code, for a bug (code-bugfix), or for a small reversible change."
disable-model-invocation: true
---

# rpi

rpi is recursive project iterate: work goes round decide, build, and review, and any stage can send it back up. Its job is landed features, not a flawless app ([principles/land-the-feature.md](principles/land-the-feature.md)): a feature line is done when its build lands and its main path works in the real app. Follow this skill only when the user ran `/rpi`. Never start it yourself.

The flow is a goal or a feature doc, its design when it has screens, its spec, the [doc gate](#doc-gate), the [build](#build), the [code gate](#code-gate), and the [PR](#pr). At each gate the run hands the work to the user, who reviews it, or runs `/batman` on the docs or `/diff-review` on the code. The run never starts `batman` or `diff-review` itself, in this session or in a child.

This session is the **conductor**. It hands every long build to a **child**, on the model [references/models.md](references/models.md) gives that job.

## Routes and docs

| Route | For | Docs | Skills |
| --- | --- | --- | --- |
| Feature | A user can do something new, or something different | `docs/feature/<slug>.md`, `docs/design/<slug>.md` for a screen, `docs/spec/<slug>.md` | `feature-new` or `feature-iterate`, `ui-design`, `to-implement-spec` |
| Goal | Work that needs several features | `docs/polaris/<slug>.md`, then one feature line at a time | `polaris`, `to-features`, then the feature route |
| Technical change | A clear target nothing a user meets changes: a dependency upgrade, an API migration, a refactor | `docs/spec/<slug>.md` with `Feature: none` | `to-implement-spec` |
| [Parity](#parity) | Behavior that exists already: an older version of this app, a report of it, another app, a confirmed mockup | One table, `.scratch/rpi/<slug>/parity.md` | `ui-design` for reference images |

The run's progress lives in the [ledger](#ledger) and in git, never in a doc. Run files follow [references/scratch.md](references/scratch.md).

## Roles

- **The conductor** (this session) talks with the user, writes the docs with the stage skills, and rules on what the user does not own. It is the user's own Claude session, the talk row of models.md. On a `gpt-6.2-*` model, say that `/rpi` runs in a Claude session in T3 Code, and stop. It keeps the conclusions the children report, checked against git, and never reads code diffs or build logs ([principles/guard-the-context.md](principles/guard-the-context.md)).
- **The children** are T3 Code child agents. **sol** builds (go-work, a parity row) and makes the fixes the user asks for. An agent a stage skill in this session would start, such as a feature skill's research agents, also runs as a child, on its row in models.md, with that skill's brief. Each job is a new `delegate_task`. Its brief starts with `Read <absolute path of this skill's directory>/references/worker.md before anything else.`, then holds paths and the job, and nothing of this conversation, not even its intent.
- **The user** decides the scope, answers the questions about what a user of the product meets, reviews the docs and the code at the two gates, and approves the PR.

## Stage skills

- **In this session:** invoke each stage skill with the skill tool. Where it says to end a turn and wait, ask with the question tool instead and go on with the answer. Where it names the next skill for the user to run, run that skill yourself, unless it is `batman` or `diff-review`. A stage skill that is not installed stops the run: name `npx skills add meritozh/skills --skill '*' -g`.
- **In a child:** after the worker line, a Codex brief names its skill as `$<name>`, which Codex reads as an explicit invocation. A Claude brief says `Use the <name> skill.`

## Budgets

Each feature line spends these, counted in the ledger ([principles/cap-the-loop.md](principles/cap-the-loop.md)):

| Stage | Budget |
| --- | --- |
| Spec | Six steps |
| Run time | Four hours for a feature line, one hour for a parity row, from its first doc or job to its build, not counting time spent waiting for the user |

When a budget runs out, nothing runs again. The next checkpoint offers `Ship what works (Recommended)`, `Cut scope`, and `Stop`, and lists what is left as risks the user carries. Shipping what works keeps what the line built, writes the line `built, budget spent` to the ledger, and moves on: to the next feature line or parity row, or to the [code gate](#code-gate) after the last.

Each run has one branch and one PR: a goal and a parity table too, however many feature lines or rows they hold.

## Checkpoints

The run moves on its own and says each move in one ledger line. It stops for the user, through the question tool following [references/asking.md](references/asking.md), only at:

- the route and its scope: the size, the goal's feature list, or the parity table;
- the questions a stage skill asks about what a user of the product meets, the design sign-off among them;
- the [doc gate](#doc-gate), once per feature line or technical change;
- the [code gate](#code-gate), once per run, after its last build;
- a back edge, which changes the scope;
- a budget that ran out.

Everything else, such as moving from a doc to the next stage, starting the build, or starting the next feature line or parity row, happens without a question.

## Setup

1. **Models.** Check that this session is not on a `gpt-6.2-*` model ([Roles](#roles)). Call `orchestrator_capabilities` once, and confirm that `gpt-6.2-sol`, which every run needs, is listed and can run a child task. With it missing, say so and stop. Any other model a job needs, such as `claude-opus-5-5` for a stage skill's candidates, is checked before that job. Never fall back to another model or to native subagents. Each child gets its row's effort unless the user names one.
2. **The tree.** `git status --short --branch`. Name uncommitted changes that are not this work's docs, and never stage them.
3. **Where the work stands.** Derive the next stage from the repo, not memory ([principles/make-operations-idempotent.md](principles/make-operations-idempotent.md)):

   ```bash
   ls .scratch/rpi .scratch/batman .scratch/diff-review 2>/dev/null
   rg -l '^Status: active' docs/polaris 2>/dev/null
   rg -l '^Status: decided' docs/feature 2>/dev/null
   ls docs/spec/*.md 2>/dev/null
   git log --format='%h %(trailers:key=Spec-Step,valueonly)' -20 | rg '#'
   ```

   | The repo shows | Start at |
   | --- | --- |
   | No doc, ledger, or table for the work the user named | [Route](#route) |
   | The user asks to work from the notes | `note` digest; each note picked becomes a route |
   | A ledger whose last `gate code` line hands the code to the user | the [PR](#pr) |
   | A `.scratch/batman/<kind>-<slug>/state.md` whose last verdict is `back to /<skill>` | that skill, with batman's hand-off; the line's doc gate stays passed |
   | A `parity.md` with a row not built | its first row not built |
   | A `parity.md` | the [code gate](#code-gate) |
   | A goal or feature doc with `Status: draft` | its skill, to settle its open questions |
   | An active goal with no `## Features` | `to-features` |
   | An active goal whose feature lines the ledger shows all built or cut | the [code gate](#code-gate) |
   | An active goal | its first feature line, in `After` order, that the ledger does not show built or cut: an undecided line goes to its `feature-new` or `feature-iterate`, a decided one to the rows below |
   | A feature doc `decided` whose feature has a user interface, with no `docs/design/<slug>.md`, or with a ledger `design` line at another feature doc hash | [design](#design), for the screens the change reaches; with none reached, record the new hash and take the next row |
   | A feature doc `decided`, no open spec | `to-implement-spec` |
   | An open spec whose `Feature:` hash is not `git hash-object docs/feature/<slug>.md` | `to-implement-spec` |
   | An open spec the ledger shows no `gate docs` line for | the [doc gate](#doc-gate) |
   | An open spec | the [build](#build), which resumes `go-work` |
   | A spec archived on this branch, with no PR open for it | the [code gate](#code-gate) |

   The rows read only the docs, ledger, and table of one work: the work the user named, or, on a bare `/rpi`, the newest ledger's. An active goal, or any other work's doc, does not fit a row for work it does not hold. Take the first row that fits, from the top, and say which in one line. Then read the ledger, `.scratch/rpi/<slug>/state.md`, for budgets spent, rulings, and accepted risks; where it disagrees with the repo, the repo wins.

## Route

Pick the route:

- **Parity**, when the user points at behavior that exists: "bring back what v1 did", "make it work like the old version", a report of an older version, another app to match, a mockup already confirmed. Parity wins over a feature whenever such a reference exists: its behavior is decided, and deciding it again only invites a redesign.
- **A feature**: one feature doc and one spec of six steps can carry it. Look up whether a feature doc or the code already does something like it, which means `feature-iterate` over `feature-new`.
- **A goal**: it needs more than one feature, and no reference decides it.
- **A technical change**: the target is clear and nothing a user or an outside caller meets changes. A change to this project's own public API or behavior is a feature.

Ask once, with the route recommended and its reason. A bug is `code-bugfix`, and a small reversible change needs no flow: say so and stop.

## Flow

```
feature           feature doc ─► ui-design (screens only) ─► spec ─► [you: docs] ─► sol go-work ─► [you: code] ─► PR
goal              polaris ─► to-features ─► per line: feature doc ─► ui-design ─► spec ─► [you: docs] ─► sol go-work
                                            after the last line: [you: code] ─► one PR
technical change  spec ─► [you: docs] ─► sol go-work ─► [you: code] ─► PR
parity            table, your scope answer ─► per row: sol builds ─► [you: code] ─► PR
```

`[you: docs]` is the [doc gate](#doc-gate) and `[you: code]` the [code gate](#code-gate). [Back edges](#back-edges) say where each failure goes. A [prototype](#prototype) can answer a question in the feature route that only a run can settle.

Take a goal's feature lines one at a time, in `After` order, on the goal's one branch. A line is built when go-work reports done and its commits check out against git; then the next line starts, without a question. After the last line, the run goes to the code gate.

## Parity

Behavior that exists is built from one table, a row at a time, with no feature doc or spec. The table is the scope and the docs the user reviews, so parity has no doc gate.

1. **The table.** Read the reference: the report, the old code at its tag (`git show <tag>:<path>`), its screenshots. Write `.scratch/rpi/<slug>/parity.md` with one row per screen or flow, in the order a user meets them: what the reference does there, quoted with its source; the current code's components and tokens that will carry it; and any difference the current stack forces. What the reference never did is not a row. Send the table, then ask once: `Build these rows in this order (Recommended)`, `Change rows`, `Stop`. The answer is the scope.
2. **The branch.** On the default branch, `git switch -c <slug>`. Every row of the table goes on this branch.
3. **Reference images.** For each row, the image the screen must match, in `.scratch/rpi/<slug>/reference/<row>.png`: the reference's own screenshot, or one taken by running the reference at its tag in a temporary worktree under `$TMPDIR`, for its layout, with `docs/design/DESIGN.md` for the current look. Only a row that neither gives gets a mockup from `ui-design` in the current look, rendered at the app's default window size.
4. **Build a row.** `delegate_task` to sol, `role: "implementation"`, `isolation: "shared"`, `title: "parity <row>: <slug>"`:

   ```text
   Read <absolute path of this skill's directory>/references/worker.md before anything else.

   Make <screen> do what row <n> of .scratch/rpi/<slug>/parity.md says, with the components and tokens the row names and docs/design/DESIGN.md. Match the layout of .scratch/rpi/<slug>/reference/<row>.png. Build only what the row names; leave other behavior as it is. Add no table, stored field, or migration: when the row needs one, stop and reply needs design. Test the row's main path through the interface a caller uses. Screenshot the screen at the app's default window size into .scratch/rpi/<slug>/shots/<row>/. One commit, an imperative subject under 72 characters. Do not edit docs/.

   Reply in three lines: done <hash> | needs design: <what> | blocked: <why>; the check you ran and its exit code; the screenshot paths.
   ```

5. **A `needs design` row** goes to the user: build it as a feature line through [Route](#route), or drop it into the table's `Not this` list.

The next row starts once a row is built, on the same branch, without a question. After the last row, the run goes to the [code gate](#code-gate).

## Prototype

When a stage skill's question in the feature route is one only a run can settle, such as whether a state model holds up or which interaction structure lets a user finish the task ([references/asking.md](references/asking.md)), its question offers `Prototype it` after the recommended answer. On that pick:

1. Run `prototype` in this session on that one question. The user drives the prototype; no child can judge it for them. A question about how a screen looks is design, not a prototype.
2. Back on the work branch, put the verdict into the open question as the source of its options, citing the `prototype/<slug>` branch, and ask the question again.

## Design

Only for a feature whose doc names a screen, a page, or a component the user sees, once the doc is `decided`:

1. **Direction.** Run `ui-design` in this session, with the feature's slug as its task name and the feature doc as its brief. Settle the direction with step 1 of its light path, or with its side-by-side comparison when the user wants to compare directions, shown with `html_preview`. Write `docs/design/<slug>.md`, short.
2. **Mockup.** Draw each screen the doc names as a static page, `docs/design/<slug>/index.html`, in the project's tokens and components from `docs/design/DESIGN.md`, with realistic mock data. It is a picture, not product code.
3. **Reference images.** Shoot each screen with ui-design's `scripts/shoot.mjs` at the app's default window size (`--size <width>x<height>`), with `--steps` for a screen behind an action, and save each as `docs/design/<slug>/<screen>.png`. These images are the reference the built screens must match. The ledger's `design` line records `git hash-object docs/feature/<slug>.md` at this moment.
4. **Sign-off.** Send the images inline, as Markdown images with absolute paths, and ask once: `This is how it should look (Recommended)`, `Change something`, `Stop`.

A run again for a changed feature doc redraws and reshoots only the screens the change reaches.

## Doc gate

Once per feature line or technical change, when its spec is written (`Feature:` hash equal to `git hash-object docs/feature/<slug>.md`; a spec with `Feature: none` has no hash):

1. Send what the user reviews: the path of each doc written or changed for this line (the goal, the feature doc, the design doc, the spec), one line on what each decides, the design's reference images inline as Markdown images with absolute paths, the spec's steps one line each, and any migration of stored data under `release-solo` or `release`, named as a step that cannot be undone.
2. Ask `Docs`: `Stop: I'll review them or run /batman (Recommended)`, `Build now`, `Change a doc`.
   - **Stop:** write `gate docs <slug>: with you` to the ledger, show the ledger, and stop. The next `/rpi` starts the build. A `/batman` in between applies its fixes to the goal or the feature doc and leaves its spec rulings as a hand-off; the next `/rpi` takes them through `to-implement-spec` and then builds, with no second doc gate.
   - **Build now:** write `gate docs <slug>: passed`, and go to the build.
   - **Change a doc:** go back to that doc's skill, then this gate again.

## Back edges

When a stage fails, the checkpoint recommends going back to the doc that must change.

| What happened | Go back to | Then run again |
| --- | --- | --- |
| The goal, its signal, or the route must change | `polaris` (Review step 3) | `to-features` when parts changed |
| The goal's `## Features` must change | `to-features` | the next feature line |
| A feature skill finds the feature contradicts the goal | `polaris` | everything after the goal |
| A later answer overturns a `## Decisions` entry or a `Not this` line | `feature-iterate` | `to-implement-spec` |
| The spec cannot deliver a feature line as decided | the feature doc first, then `to-implement-spec` | the build |
| `go-work` blocked: the step cannot be done as written | `to-implement-spec`; landed steps stay | the build |
| `go-work` blocked: the feature is wrong | `feature-iterate` | `to-implement-spec`; the build |
| The direction is wrong | [design](#design) | `to-implement-spec` for the changed UI steps; the build |
| The behavior on a screen is wrong | `feature-iterate`, or the parity row | from there |
| A prototype verdict contradicts a `decided` feature doc | `feature-iterate` | from there |

A stage that runs again changes only what the failure touched. A doc changed after its doc gate is not gated again; the code gate lists it. A `feature-iterate` that changes what a screen shows runs [design](#design) again for that screen before `to-implement-spec`, so the code gate shows the new reference image.

## Build

1. The run's first build creates the branch: on the default branch, `git switch -c <slug>`, with the goal's slug for a goal. Every later feature line of the goal builds on that branch, without switching.
2. Commit the goal, the feature doc, the design docs under `docs/design/`, the spec, `docs/GLOSSARY.md`, and `docs/NOTES.md`, whichever changed, as one docs commit. Stage only those paths. Record `start=$(git rev-parse HEAD)`.
3. `delegate_task` to sol, `role: "implementation"`, `isolation: "shared"`, `title: "go-work: <slug>"`:

   ```text
   Read <absolute path of this skill's directory>/references/worker.md before anything else.

   $go-work <slug>

   You are the coordinator of this run. The spec, the feature doc, and the glossary are committed. When a step is blocked, finish the steps already running, stop, and report why. A check only a person can make goes on the sign-off list; it never blocks a step.
   [A feature with screens only:] When every step has landed, run the app and screenshot each screen that has a reference image in docs/design/<slug>/, at the app's default window size, in the state its reference shows, into .scratch/rpi/<slug>/shots/<screen>.png. A screen you cannot reach goes on the sign-off list.

   Reply in four lines: done | blocked at step <n>: <why>; the final check and its exit code; the sign-off list; the screenshot paths.
   ```

4. Check the report against git ([principles/prove-it-works.md](principles/prove-it-works.md)): `git log --format='%h %s %(trailers:key=Spec-Step,valueonly)' <start>..HEAD`, and whether the spec moved to `docs/spec/archived/`. A blocked step goes to [Back edges](#back-edges).

## Code gate

Once per run, after its last build or parity row:

1. Send what the user reviews: `git log --oneline <default branch>..HEAD`; the feature lines or parity rows built and those cut; each build's final check and its exit code; each sign-off list; each screen's screenshot beside its reference image, inline as Markdown images with absolute paths; the docs changed after their doc gate; `needs design` items; and budgets that ran out.
2. Ask `Code`: `Stop: I'll review it or run /diff-review <default branch>..HEAD (Recommended)`, `Write, push, and open the PR`, `Write the PR only`. Changes the user names in the answer go to the [PR](#pr)'s fixes, then this gate again.
   - **Stop:** write `gate code: with you @ <short HEAD>` to the ledger, show the ledger, and stop. The next `/rpi` goes to the [PR](#pr).
   - **Either PR answer:** go to the PR's step 2 with that answer.

## PR

1. **Fixes.** The user names what to change: findings of a `/diff-review` round on this branch, in `.scratch/diff-review/<branch, with / as ->/round-*.md`, or changes in their own words. When a round file holds findings the user has not named either way, list them and ask one multi-select question naming which to fix, recommended the CRITICAL and HIGH ones. With nothing to fix, go to step 2. Otherwise record `fix_start=$(git rev-parse HEAD)` and send everything picked to sol in one job, `role: "implementation"`, `isolation: "shared"`, `title: "fix: <slug>"`:

   ```text
   Read <absolute path of this skill's directory>/references/worker.md before anything else.

   Fix <findings <numbers> of <round file> | these changes: <the user's words>> in this checkout. For each: write the test that fails on the current code, through the interface a caller uses, run it red, fix the code, run it green. Change only what the item needs, on the lowest rung of the ladder in <absolute path of this skill's principles/defend-the-real-case.md>: a refusal, a narrower path, or a change in place. Add no type, state, stored field, module, migration, retry, or compatibility path. When an item needs one, leave it unfixed. One commit per item, an imperative subject under 72 characters. Do not edit docs/.

   Reply with one line per item: fixed <hash> | could not: <why> | needs design: <what it needs, and why nothing smaller holds>, then the check you ran and its exit code.
   ```

   Check the reply against git: `git log --oneline <fix_start>..HEAD`.
2. **Open it.** Unless the code gate already has the answer, ask `PR`: `Write, push, and open it (Recommended)`, `Write it only`, `Stop`. Run `pr`, which calls `show-me` for the Summary, with the risks the user carries: `needs design` items, fixes that could not be made, and budgets that ran out. Push and open only on `Write, push, and open`. Never force-push or merge.

## Ledger

End every turn that moves the run with the ledger, and write the same lines to `.scratch/rpi/<slug>/state.md`, plus one line per ruling, accepted risk, and move the conductor made on its own:

```
rpi · <slug> · route: parity | feature | goal | technical · built 1/15
line     <the feature line or parity row> · started <date time> · run time 2h10m of 4h
design   docs/design/<slug>.md @ feature <short hash>, 3 reference images, signed off
gate     docs <slug>: passed | with you
build    <start>..HEAD, 4/6 steps | blocked at step 3: <why>
gate     code: with you @ <short hash>
next     <the stage that runs next>
```

`built` counts feature lines and parity rows built on the run's branch, over all the run has in scope. `run time` adds up the time this line's jobs and turns ran, without the time spent waiting for the user. Leave out a line that does not apply. `.scratch/rpi/<slug>/` takes the slug of the run's first doc or table. Delete it when the PR is open.

## Rules

- Never send a later round to a running child's thread.
- One writer at a time ([principles/separate-shared-state.md](principles/separate-shared-state.md)). While sol builds or fixes, the conductor writes nothing.
- Between checkpoints, work without stopping. Ask only through the question tool, and only at a [checkpoint](#checkpoints). Never end a turn to wait for a reply in text. A gate's `Stop` ends the run until the next `/rpi`.
- No child adds a requirement, an acceptance check, or a gate. A check only a person can make goes on the sign-off list.
- The docs say what is true, not how the run got there: no meeting record, no roadmap, no dates or progress. Every doc goes through `technical-writing`. The stage skills run it. Run it yourself on sections you change outside a stage skill, such as a back edge's fix.
- An idea outside the current work, from the user or a child, goes to `note` in one line, and the run goes on.
- Never push, force-push, or merge outside the [PR](#pr) step. The conductor commits only the docs commit at the build. sol commits the code.
- When the user stops, show the ledger and stop. `/rpi` later resumes from the repo and `state.md`.
