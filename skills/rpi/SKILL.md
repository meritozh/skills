---
name: rpi
description: "Land features from the first talk to the PR in T3 Code, conducted by the user's own Claude session, with child agents (via delegate_task) as builders and fresh-eyed reviewers. Three routes: parity, for bringing back or copying behavior that already exists (an older version, a report, another app), built screen by screen from one table; a feature, decided in a feature doc (feature-new or feature-iterate), designed with ui-design, specified in six steps at most (to-implement-spec); and a goal (polaris) cut into feature lines. Each feature line gets one battle (batman, blockers only), one build (sol, go-work), one review round plus a verify round (astra, diff-review), and the user's sign-off on every screen against its reference image. Budgets are counted; when one runs out, the run ships what works. The user decides scope, signs off screens, and approves the PR; the conductor moves the rest. Use when the user runs /rpi in T3 Code. Not outside T3 Code, for a bug (code-bugfix), or for a small reversible change."
disable-model-invocation: true
---

# rpi

rpi is recursive project iterate: work goes round decide, build, and review, and any stage can send it back up. Its job is landed features, not a flawless app ([principles/land-the-feature.md](principles/land-the-feature.md)): a feature line is done when its main path works in the real app and the user signed off its screens. Follow this skill only when the user ran `/rpi`. Never start it yourself.

This session is the **conductor**. It hands every job that needs fresh eyes or a long build to a **child**, on the model [references/models.md](references/models.md) gives that job.

## Routes and docs

| Route | For | Docs | Skills |
| --- | --- | --- | --- |
| [Parity](#parity) | Behavior that exists already: an older version of this app, a report of it, another app, a confirmed mockup | One table, `.scratch/rpi/<slug>/parity.md` | `ui-design` for reference images |
| Feature | A user can do something new, or something different | `docs/feature/<slug>.md`, `docs/design/<slug>.md` for a screen, `docs/spec/<slug>.md` | `feature-new` or `feature-iterate`, `ui-design`, `to-implement-spec` |
| Goal | Work that needs several features | `docs/polaris/<slug>.md`, then one feature line at a time | `polaris`, `to-features`, then the feature route |
| Technical change | A clear target nothing a user meets changes: a dependency upgrade, an API migration, a refactor | `docs/spec/<slug>.md` with `Feature: none` | `to-implement-spec` |

The run's progress lives in the [ledger](#ledger) and in git, never in a doc. Run files follow [references/scratch.md](references/scratch.md).

## Roles

- **The conductor** (this session) talks with the user, writes the docs with the stage skills, defends in a battle, and rules on what the user does not own. It is the user's own Claude session, the talk row of models.md. On a `gpt-6.2-*` model, say that `/rpi` runs in a Claude session in T3 Code, and stop. It keeps the conclusions the children report, checked against git, and never reads code diffs or build logs ([principles/guard-the-context.md](principles/guard-the-context.md)).
- **The children** are T3 Code child agents. **sol** builds (go-work, a parity row) and fixes. **astra** prosecutes a doc (batman) and reviews code (diff-review). **`claude-opus-5-5`** judges a screen against its reference image. An agent a stage skill in this session would start, such as a feature skill's research agents, also runs as a child, on its row in models.md, with that skill's brief. Each job is a new `delegate_task`. Its brief starts with `Read <absolute path of this skill's directory>/references/worker.md before anything else.`, then holds paths and the job, and nothing of this conversation, not even its intent.
- **The user** decides the scope, answers the questions about what a user of the product meets, signs off each screen, and approves the PR.

## Stage skills

- **In this session:** invoke each stage skill with the skill tool. Where it says to end a turn and wait, ask with the question tool instead and go on with the answer. Where it names the next skill for the user to run, run that skill yourself. A stage skill that is not installed stops the run: name `npx skills add meritozh/skills --skill '*' -g`.
- **In a child:** after the worker line, a Codex brief names its skill as `$<name>`, which Codex reads as an explicit invocation. A Claude brief says `Use the <name> skill.`

## Budgets

Each feature line spends these, counted in the ledger ([principles/cap-the-loop.md](principles/cap-the-loop.md)):

| Stage | Budget |
| --- | --- |
| Battle | One, on one doc: the feature doc for a feature, the spec for a technical change, the goal once for a goal. Blockers only. The design doc and a feature's spec are not battled |
| Spec | Six steps |
| Visual | One comparison and one fix round per screen, then the user's sign-off |
| Review | One round, then one round that verifies the fixes |
| Run time | Four hours for a feature line, one hour for a parity row, from its first doc or job to its sign-off, not counting time spent waiting for the user |

When a budget runs out, nothing runs again. The next checkpoint offers `Ship what works (Recommended)`, `Cut scope`, and `Stop`, and lists what is left as risks the user carries. Shipping what works keeps what the line built and moves on: to the next feature line or parity group, or to the [PR gate](#pr-gate) after the last.

Each run has one branch and one PR: a goal and a parity table too, however many feature lines or groups they hold.

## Checkpoints

The run moves on its own and says each move in one ledger line. It stops for the user, through the question tool following [references/asking.md](references/asking.md), only at:

- the route and its scope: the size, the goal's feature list, or the parity table;
- the questions a stage skill asks about what a user of the product meets;
- a battle's open answers and disputes;
- a step that cannot be undone, such as a migration of stored data under `release-solo` or `release`;
- each screen's sign-off;
- a back edge, which changes the scope;
- a budget that ran out;
- the PR gate, once, after the run's last feature line or parity group.

Everything else, such as starting a battle, applying an agreed fix, moving from a doc to the next stage, starting the build, sending accepted findings to sol, or starting the next feature line or parity group, happens without a question.

## Setup

1. **Models.** Check that this session is not on a `gpt-6.2-*` model ([Roles](#roles)). Call `orchestrator_capabilities` once, and confirm that `gpt-6.2-sol` and `gpt-6.2-astra`, which every run needs, are listed and can run a child task. With one missing, say which and stop. `claude-opus-5-5`, which judges screens, is checked before the first screen; with it missing, the screen goes to the user's sign-off without a comparison, and the checkpoint says so. Never fall back to another model or to native subagents. Each child gets its row's effort unless the user names one.
2. **The tree.** `git status --short --branch`. Name uncommitted changes that are not this work's docs, and never stage them.
3. **Where the work stands.** Derive the next stage from the repo, not memory ([principles/make-operations-idempotent.md](principles/make-operations-idempotent.md)):

   ```bash
   ls .scratch/rpi 2>/dev/null
   rg -l '^Status: active' docs/polaris 2>/dev/null
   rg -l '^Status: decided' docs/feature 2>/dev/null
   ls docs/spec/*.md 2>/dev/null
   git log --format='%h %(trailers:key=Spec-Step,valueonly)' -20 | rg '#'
   ```

   | The repo shows | Start at |
   | --- | --- |
   | Nothing for this work | [Route](#route) |
   | The user asks to work from the notes | `note` digest; each note picked becomes a route |
   | A `parity.md` whose rows are all signed off and whose groups are all reviewed | the [PR gate](#pr-gate) |
   | A `parity.md` | its first row not signed off, else its first group not reviewed |
   | A goal or feature doc with `Status: draft` | its skill, to settle its open questions |
   | An active goal with no `## Features` | `to-features` |
   | An active goal that the ledger shows unbattled | its [battle](#battle) |
   | An active goal whose feature lines the ledger shows all reviewed or cut | the [PR gate](#pr-gate) |
   | An active goal | its first feature line, in `After` order, that the ledger does not show reviewed or cut: an undecided line goes to its `feature-new` or `feature-iterate`, a decided one to the rows below |
   | A feature doc `decided` that the ledger shows unbattled | its [battle](#battle) |
   | A feature doc `decided` whose feature has a user interface, with no `docs/design/<slug>.md`, or with a ledger `design` line at another feature doc hash | [design](#design), for the screens the change reaches; with none reached, record the new hash and take the next row |
   | A feature doc `decided`, no open spec | `to-implement-spec` |
   | A spec with `Feature: none` that the ledger shows unbattled | its battle |
   | An open spec | the [build](#build), which resumes `go-work` |
   | A spec archived by commits not yet reviewed | the [visual check](#visual-check) for a feature with a user interface whose screens are not signed off, else [review](#review) |
   | A feature or technical change whose review is done | the [PR gate](#pr-gate) |

   Take the first row that fits, from the top, and say which in one line. Then read the ledger, `.scratch/rpi/<slug>/state.md`, for budgets spent, rulings, and accepted risks; where it disagrees with the repo, the repo wins.

## Route

Pick the route:

- **Parity**, when the user points at behavior that exists: "bring back what v1 did", "make it work like the old version", a report of an older version, another app to match, a mockup already confirmed. Parity wins over a feature whenever such a reference exists: its behavior is decided, and deciding it again only invites a redesign.
- **A feature**: one feature doc and one spec of six steps can carry it. Look up whether a feature doc or the code already does something like it, which means `feature-iterate` over `feature-new`.
- **A goal**: it needs more than one feature, and no reference decides it.
- **A technical change**: the target is clear and nothing a user or an outside caller meets changes. A change to this project's own public API or behavior is a feature.

Ask once, with the route recommended and its reason. A bug is `code-bugfix`, and a small reversible change needs no flow: say so and stop.

## Flow

```
parity            table ─► per row: sol builds ─► opus compares ─► sol fixes once ─► you sign off ─┐
                                                                                                   ▼
feature           feature doc ─► ⚔ ─► design ─► spec (≤6 steps) ─► sol go-work                    review 1 + verify ─► PR
                                                  ─► opus compares ─► sol fixes once ─► you sign off ─┘
goal              polaris ─► to-features ─► ⚔ goal ─► each feature line to its review ─► one PR
technical change  spec ─► ⚔ ─► sol go-work ─► review 1 + verify ─► PR
```

`⚔` is the line's one [battle](#battle). [Back edges](#back-edges) say where each failure goes. A [prototype](#prototype) can answer a question in the feature route that only a run can settle.

Take a goal's feature lines one at a time, in `After` order, on the goal's one branch. Each line goes from its feature doc to its review; then the next line starts, without a question. After the last line, the goal gets one [PR gate](#pr-gate).

## Parity

Behavior that exists is built from one table, a row at a time, with no feature doc, spec, or battle.

1. **The table.** Read the reference: the report, the old code at its tag (`git show <tag>:<path>`), its screenshots. Write `.scratch/rpi/<slug>/parity.md` with one row per screen or flow, in the order a user meets them: what the reference does there, quoted with its source; the current code's components and tokens that will carry it; and any difference the current stack forces. What the reference never did is not a row. Send the table, then ask once: `Build these rows in this order (Recommended)`, `Change rows`, `Stop`. The answer is the scope.
2. **The branch.** On the default branch, `git switch -c <slug>`. Every row and group of the table goes on this branch.
3. **Reference images.** For each row, the image the screen must match, in `.scratch/rpi/<slug>/reference/<row>.png`: the reference's own screenshot, or one taken by running the reference at its tag in a temporary worktree under `$TMPDIR`, for its layout, with `docs/design/DESIGN.md` for the current look. Only a row that neither gives gets a mockup from `ui-design` in the current look, rendered at the app's default window size.
4. **Build a row.** `delegate_task` to sol, `role: "implementation"`, `isolation: "shared"`, `title: "parity <row>: <slug>"`:

   ```text
   Read <absolute path of this skill's directory>/references/worker.md before anything else.

   Make <screen> do what row <n> of .scratch/rpi/<slug>/parity.md says, with the components and tokens the row names and docs/design/DESIGN.md. Match the layout of .scratch/rpi/<slug>/reference/<row>.png. Build only what the row names; leave other behavior as it is. Add no table, stored field, or migration: when the row needs one, stop and reply needs design. Test the row's main path through the interface a caller uses. Screenshot the screen at the app's default window size into .scratch/rpi/<slug>/shots/<row>/. One commit, an imperative subject under 72 characters. Do not edit docs/.

   Reply in three lines: done <hash> | needs design: <what> | blocked: <why>; the check you ran and its exit code; the screenshot paths.
   ```

5. **Compare, fix once, sign off** as the [visual check](#visual-check) says, with the row's reference image.
6. **A `needs design` row** goes to the user: build it as a feature line through [Route](#route), or drop it into the table's `Not this` list.

Group the rows a user can use together, five at most. Before a group's first row, record `start=$(git rev-parse HEAD)`; after its last row is signed off, take the group through [review](#review) on `<start>..HEAD`. The next group starts on the same branch, without a question. After the last group, the table gets one [PR gate](#pr-gate).

## Battle

Each feature line gets one battle, blockers only ([Budgets](#budgets)). The prosecutor is astra on the judgment row of models.md; this session wrote the doc, so the judge and the author are never the same model.

1. **Pin the doc.** `git hash-object <doc>`. The doc may be uncommitted.
2. **Prosecute.** `delegate_task` with the astra target, `role: "review"`, `isolation: "shared"`, `title: "batman: <doc>"`, and batman's prosecutor brief (batman step 2) as the task, with its last-battle line set to blockers only, the absolute path of batman's `references/prosecution.md`, and batman's report file. Then follow the `next` it returns. Do not poll.
3. **Defend** every objection in one pass, as batman step 4 says.
4. **Press.** A new `delegate_task` on astra with batman step 5's press brief, and nothing else. One press round.
5. **Rule.** Apply the agreed fixes without asking. Ask the user only about the open answers and the disputes, as batman step 6 says for a caller that applies fixes itself.
6. **Apply** as batman step 7 says.

A doc changed later, by a ruling or a back edge, is not battled again: its line's battle is spent. The [PR gate](#pr-gate) lists the lines changed since the battle as unbattled.

## Prototype

When a stage skill's question in the feature route is one only a run can settle, such as whether a state model holds up or which interaction structure lets a user finish the task ([references/asking.md](references/asking.md)), its question offers `Prototype it` after the recommended answer. On that pick:

1. Run `prototype` in this session on that one question. The user drives the prototype; no child can judge it for them. A question about how a screen looks is design, not a prototype.
2. Back on the work branch, put the verdict into the open question as the source of its options, citing the `prototype/<slug>` branch, and ask the question again.

## Design

For a feature whose doc names a screen, a page, or a component the user sees, after its battle:

1. **Direction.** Run `ui-design` in this session, with the feature's slug as its task name and the feature doc as its brief. Settle the direction with step 1 of its light path, or with its side-by-side comparison when the user wants to compare directions, shown with `html_preview`. Write `docs/design/<slug>.md`, short.
2. **Mockup.** Draw each screen the doc names as a static page, `docs/design/<slug>/index.html`, in the project's tokens and components from `docs/design/DESIGN.md`, with realistic mock data. It is a picture, not product code.
3. **Reference images.** Shoot each screen with ui-design's `scripts/shoot.mjs` at the app's default window size (`--size <width>x<height>`), with `--steps` for a screen behind an action, and save each as `docs/design/<slug>/<screen>.png`. These images are the reference the built screens must match. The ledger's `design` line records `git hash-object docs/feature/<slug>.md` at this moment.
4. **Sign-off.** Send the images inline, as Markdown images with absolute paths, and ask once: `This is how it should look (Recommended)`, `Change something`, `Stop`.

A run again for a changed feature doc redraws and reshoots only the screens the change reaches.

## Back edges

When a stage fails, the checkpoint recommends going back to the doc that must change. The line's battle is spent, so no doc is battled again.

| What happened | Go back to | Then run again |
| --- | --- | --- |
| A goal ruling changes the goal, its signal, or the route | `polaris` (Review step 3) | `to-features` when parts changed |
| A goal ruling on `## Features` | `to-features`, with the hand-off | the next feature line |
| A feature skill finds the feature contradicts the goal | `polaris` | everything after the goal |
| A feature ruling overturns a `## Decisions` entry or a `Not this` line | `feature-iterate` | `to-implement-spec` |
| The spec cannot deliver a feature line as decided | the feature doc first (batman's rule), then `to-implement-spec` | the build |
| `go-work` blocked: the step cannot be done as written | `to-implement-spec`; landed steps stay | the build |
| `go-work` blocked: the feature is wrong | `feature-iterate` | `to-implement-spec`; the build |
| A screen misses its reference image | [sol fix](#visual-check), once | the comparison on that screen |
| The direction is wrong | [design](#design) | `to-implement-spec` for the changed UI steps; the build |
| The behavior on a screen is wrong | `feature-iterate`, or the parity row | from there |
| A prototype verdict contradicts a `decided` feature doc | `feature-iterate` | from there |
| A review finding: the code misses the docs | [sol fix](#review) | the verify round |
| A review finding, or a `needs design` reply: the docs are wrong | `feature-iterate`, which takes a new spec for the change | from there, as a new feature line |

A stage that runs again changes only what the failure touched. A `feature-iterate` that changes what a screen shows runs [design](#design) again for that screen before `to-implement-spec`, so the visual check compares against the new reference image.

## Build

When the feature doc and its design are settled and the spec is written (`Feature:` hash equal to `git hash-object docs/feature/<slug>.md`; a spec with `Feature: none` has no hash, and its battle is done):

1. **Ask first only** when the spec migrates stored data under `release-solo` or `release`, or when a battle left an `overruled` objection: name it, and ask `Build (Recommended)`, `Change a doc first`, `Stop`. Otherwise say in one line that the build starts.
2. On the default branch, `git switch -c <slug>`. A goal's first feature line creates the branch with the goal's slug; every later line stays on it.
3. Commit the goal, the feature doc, the design docs under `docs/design/`, the spec, `docs/GLOSSARY.md`, and `docs/NOTES.md`, whichever changed, as one docs commit. Stage only those paths. Record `start=$(git rev-parse HEAD)`.
4. `delegate_task` to sol, `role: "implementation"`, `isolation: "shared"`, `title: "go-work: <slug>"`:

   ```text
   Read <absolute path of this skill's directory>/references/worker.md before anything else.

   $go-work <slug>

   You are the coordinator of this run. The spec, the feature doc, and the glossary are committed. When a step is blocked, finish the steps already running, stop, and report why. A check only a person can make goes on the sign-off list; it never blocks a step.
   [A feature with screens only:] When every step has landed, run the app and screenshot each screen that has a reference image in docs/design/<slug>/, at the app's default window size, in the state its reference shows, into .scratch/rpi/<slug>/shots/<screen>.png. A screen you cannot reach goes on the sign-off list.

   Reply in four lines: done | blocked at step <n>: <why>; the final check and its exit code; the sign-off list; the screenshot paths.
   ```

5. Check the report against git ([principles/prove-it-works.md](principles/prove-it-works.md)): `git log --format='%h %s %(trailers:key=Spec-Step,valueonly)' <start>..HEAD`, and whether the spec moved to `docs/spec/archived/`. A blocked step goes to [Back edges](#back-edges).

## Visual check

For each screen of a feature with a user interface, and for each parity row. The screenshots come from the build's reply or the parity row's reply; a screen with none goes to the user's sign-off with its reference image only, and the checkpoint says so.

1. **Compare.** `delegate_task` to `claude-opus-5-5`, `role: "review"`, `isolation: "shared"`, `title: "screen check: <screen>"`:

   ```text
   Read <absolute path of this skill's directory>/references/worker.md before anything else.

   Use the ui-design skill, review only (references/task-review.md), with the reference-image rule of its references/visual-review.md. Compare the built screen in <screenshot paths> with its reference image <path>, under docs/design/DESIGN.md. List each place the screen departs from the reference: an edge off the grid, two controls of one kind styled differently, text and controls in one row off one baseline, a part of the reference missing. No score. Write the list to .scratch/rpi/<slug>/check-<screen>.md.

   Reply with one line per deviation (#<n> <where>: <what differs>), and the path.
   ```

2. **Fix once.** Send every deviation to sol in one job, `role: "implementation"`:

   ```text
   Read <absolute path of this skill's directory>/references/worker.md before anything else.

   $ui-design fix the deviations in .scratch/rpi/<slug>/check-<screen>.md in this checkout, so the screen matches <reference image path>, with the project's existing tokens and components. Screenshot the screen again into <screenshot directory>. One commit, an imperative subject under 72 characters. Do not edit docs/.

   Reply with one line per deviation: fixed | could not: <why>; the commit; the project's type check and lint and their exit codes.
   ```

3. **Sign off.** Send the new screenshot beside its reference image inline, as Markdown images with absolute paths, with any deviation sol could not fix and the sign-off list from the build. Ask: `Ship this screen (Recommended)`, `Fix <what>`, `Stop`. A `Fix` answer gets one more sol job and then this question again; the screen gets no more comparisons.

## Review

Once per feature line or parity group, after its screens are signed off:

1. `delegate_task` to astra, `role: "review"`, `isolation: "shared"`, `title: "diff-review: <slug>"`:

   ```text
   Read <absolute path of this skill's directory>/references/worker.md before anything else.

   $diff-review <start>..HEAD

   The feature is docs/feature/<slug>.md (with Feature: none, the target in the spec's summary; for parity, .scratch/rpi/<slug>/parity.md). Report only.

   Reply with the verdict and sign-off, one line per finding (#<n> [<severity>] <file:line> <title>), and the path of the round file diff-review writes.
   ```

2. **Rule without asking**, by [principles/defend-the-real-case.md](principles/defend-the-real-case.md): fix CRITICAL and HIGH, and accept MEDIUM and LOW on a case the docs do not decide as a known limit, unless it would lose or expose the user's data. Remove every `removable` item. Ask the user only about a finding that says the docs are wrong, which is a back edge. Say the rulings in the ledger.
3. **Fix.** Record `fix_start=$(git rev-parse HEAD)`. A new `delegate_task` to sol, `role: "implementation"`, `isolation: "shared"`, naming the findings to fix, the removable items, and the round file:

   ```text
   Read <absolute path of this skill's directory>/references/worker.md before anything else.

   Fix review findings <numbers> of .scratch/diff-review/<slug>/round-<n>.md in this checkout. For each: write the test that fails on the current code, through the interface a caller uses, run it red, fix the code, run it green. Change only what the finding needs, on the lowest rung of the ladder in <absolute path of this skill's principles/defend-the-real-case.md>: a refusal, a narrower path, or a change in place. Add no type, state, stored field, module, migration, retry, or compatibility path. When a finding needs one, leave it unfixed. One commit per finding class, an imperative subject under 72 characters. Do not edit docs/.
   [Removable items only:] Remove <items> from that round file, with the tests that only cover them, and keep every other test green. One commit for all of them.

   Reply with one line per finding, and one for the removals: fixed <hash> | could not: <why> | needs design: <what it needs, and why nothing smaller holds>, then the check you ran and its exit code.
   ```

4. **Verify.** A new astra job on `<fix_start>..HEAD`, saying it is round 2: diff-review checks each fix against the earlier round file, and raises a new finding only when it is CRITICAL or the fixes broke something that worked. A CRITICAL there gets one more sol fix. Nothing is reviewed after that; what is left, and every `needs design`, goes to the PR gate as a risk.

## PR gate

Once per run, after its last feature line or parity group. Send `git log --oneline <default branch>..HEAD`, the feature lines or parity rows landed and those cut, the screens signed off, each review's verdict, and the risks the user carries: accepted findings, `needs design` items, lines changed after a battle, and budgets that ran out. Then ask one question, `PR`: `Write, push, and open it (Recommended)`, `Write it only`, `Stop`. Run `pr`, which calls `show-me` for the Summary. Push and open only on the first answer. Never force-push or merge.

## Ledger

End every turn that moves the run with the ledger, and write the same lines to `.scratch/rpi/<slug>/state.md`, plus one line per ruling, accepted risk, and move the conductor made on its own:

```
rpi · <slug> · route: parity | feature | goal | technical · landed 1/15
line     <the feature line or parity group> · started <date time> · run time 2h10m of 4h
battle   docs/feature/<slug>.md ⚔ holds after fixes @ <short hash>
design   docs/design/<slug>.md @ feature <short hash>, 3 reference images, signed off
build    <start>..HEAD, 4/6 steps | blocked at step 3: <why>
screens  2/3 signed off · <screen>: 2 deviations, fix sent
review   round 1: 1 high fixed, 2 medium accepted · verify: clean
next     <the stage that runs next>
```

`landed` counts feature lines reviewed and parity rows signed off on the run's branch, over all the run has in scope. `run time` adds up the time this line's jobs and turns ran, without the time spent waiting for the user. Leave out a line that does not apply. `.scratch/rpi/<slug>/` takes the slug of the run's first doc or table. Delete it when no feature line or parity row is left. diff-review deletes its own directory once the branch merges.

## Rules

- Never send a later round to a running child's thread.
- One writer at a time ([principles/separate-shared-state.md](principles/separate-shared-state.md)). While sol builds or fixes, the conductor writes nothing. A prosecutor and a reviewer edit nothing.
- Between checkpoints, work without stopping. Ask only through the question tool, and only at a [checkpoint](#checkpoints). Never end a turn to wait for a reply in text.
- No child adds a requirement, an acceptance check, or a gate. A check only a person can make goes on the sign-off list.
- The docs say what is true, not how the run got there: no meeting record, no roadmap, no dates or progress. Every doc goes through `technical-writing` before it is battled. The stage skills run it. Run it yourself on sections you change outside a stage skill, such as an applied ruling.
- An idea outside the current work, from the user, a battle, or a review, goes to `note` in one line, and the run goes on.
- Never push, force-push, or merge outside the PR gate. The conductor commits only the docs commit at the build. sol commits the code.
- When the user stops, show the ledger and stop. `/rpi` later resumes from the repo and `state.md`.
