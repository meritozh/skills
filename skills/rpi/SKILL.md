---
name: rpi
description: "Land one feature from an idea to a PR in T3 Code: shape writes the product doc page and the build plan, you review them or run /batman, sol builds the plan with go-work, you review the diff or run /diff-review, sol makes the fixes you pick, and pr opens the PR. One feature, one branch, one PR per run; a goal of several features is a list in docs/README.md that each run takes one line from. The run asks you at the scope, the two gates, and the PR, and never starts batman or diff-review itself. User-invoked only: use when the user runs /rpi in T3 Code. Not outside T3 Code, or for a bug (code-bugfix)."
disable-model-invocation: true
---

# rpi

User-invoked only: follow this skill only when the user ran `/rpi`, in T3 Code. Never start it yourself.

```
idea ─► shape ─► [you: doc page + plan, or /batman] ─► sol: go-work ─► [you: diff, or /diff-review] ─► sol: fixes ─► pr
```

This session conducts: it runs `shape` and `pr` itself, talks with the user, and hands the build and the fixes to a sol child through `delegate_task`. It never reads code diffs or build logs; it reads the children's reports and checks them against `git log`. It never starts `batman` or `diff-review`, in this session or in a child. Between the stops below, it moves without asking.

## Setup

1. This session runs on a Claude model; on a `gpt-6.2-*` model, say that `/rpi` runs in a Claude session and stop. Call `orchestrator_capabilities` once and confirm `gpt-6.2-sol` can run a child task; otherwise say so and stop.
2. `git status --short --branch`. Name uncommitted changes that are not this work's files, and never stage them.
3. Find where the work stands, from the files, and say which in one line:

   | The repo shows | Start at |
   | --- | --- |
   | No `.scratch/shape/<slug>.md` for the work the user named, or a bare `/rpi` with none | [Shape](#shape) |
   | A plan with no `## Run` line | the [doc gate](#doc-gate) |
   | `Run: docs passed`, and steps not all landed (`git log --oneline \| grep 'step [0-9]'`) | the [build](#build) |
   | All steps landed, no `Run: code` line | the [code gate](#code-gate) |
   | `Run: code with you` | the [PR](#pr) |

   The slug is the plan's file name. With several plans and no slug named, ask which.

## Shape

Run `shape` in this session. Its one scope question goes to the user through the question tool. When the idea is several features, shape lists them in `docs/README.md` and shapes the first; each later `/rpi` takes the next line of that list that has no doc page yet, and says which.

## Doc gate

Send the doc page path, the plan path, the plan's steps one line each, and its *Decisions* and *Not covered*. For a feature with a screen, say so: the user may run `/ui-design` before the build. Then ask `Docs`:

- `Stop: I'll review them or run /batman (Recommended)`: append `Run: docs with you` to the plan and stop. The next `/rpi` builds; a `/batman` in between changes the plan through `/shape`, and the gate is not asked again.
- `Build now`: append `Run: docs passed` and go on.
- `Change something`: take the change to `shape`, then ask again.

## Build

1. On the default branch, `git switch -c <slug>`. Commit the doc page, and the `docs/README.md` line when it changed, as `docs: <topic>`.
2. `delegate_task` to sol, `role: "implementation"`, `isolation: "shared"`, `title: "go-work: <slug>"`:

   ```text
   $go-work <slug>

   Build .scratch/shape/<slug>.md in this checkout, every step in order, as go-work says. Add nothing the plan does not name. When a step cannot be done as written, stop and report why. Reply in three lines: done | blocked at step <n>: <why>; the final check and its exit code; anything left for a person to look at.
   ```

3. Check the report against `git log --oneline <default branch>..HEAD`. A blocked step goes to the user with the child's reason and two options: `Change the plan` (`shape`, then the build again from the next step) or `Stop`.

## Code gate

Send `git log --oneline <default branch>..HEAD`, the final check and its exit code, and what the child left for a person. Then ask `Code`:

- `Stop: I'll review it or run /diff-review <default branch>..HEAD (Recommended)`: append `Run: code with you @ <short HEAD>` to the plan and stop. The next `/rpi` goes to the PR.
- `Open the PR`: go to the PR's step 2.
- `Change something`: the user's words go to the PR's step 1, then this gate again.

## PR

1. **Fixes.** Findings of a `/diff-review` round on this branch are in `.scratch/diff-review/<branch, with / as ->/round-*.md`. List the ones the user has not ruled on and ask one multi-select question naming which to fix, recommended the CRITICAL and HIGH ones. Send the picked findings, or the user's own words, to sol in one job, `role: "implementation"`, `isolation: "shared"`, `title: "fix: <slug>"`:

   ```text
   Fix <findings <numbers> of <round file> | these changes: <the user's words>> in this checkout. For each: change only what the item needs, run the project's check, and commit as `fix: <what>`. Add no type, state, stored field, module, retry, or compatibility path; when an item needs one, leave it and say why. Reply with one line per item: fixed <hash> | could not: <why>, then the check and its exit code.
   ```

   Check the reply against `git log`, then ask `Code` again with the items that could not be fixed as risks the user carries.
2. **Open it.** Run `pr`, which pushes, opens the PR, and deletes the plan. Never force-push or merge.

## Rules

- Push only in the PR step. This session commits only the docs commit; sol commits the code.
- One run is one feature. A stop at a gate ends the run until the next `/rpi`.
- An idea outside this feature gets one line in the plan's *Not covered*, and the run goes on.
