---
name: go-work
description: "Build what a shape plan says, step by step: read .scratch/shape/<slug>.md once, branch and commit the doc page, land each step as one commit whose subject starts with step <n>, run that step's check, and stop at the first step that cannot be done as written. Builds the plan and nothing more: no extension, no extra tests, no refactor the plan does not name. Resumes from git log. Use when the user asks to build, implement, continue, or resume a feature that has a plan (开始实现, 继续做, 按计划做). Not for code with no plan, or for changing the plan, which is shape."
---

# go-work

Run this skill when the user ran `/go-work`, or when the request matches the description. Say so in one line when you start it without `/go-work`.

Input: a slug, or nothing. With nothing, take the only file in `.scratch/shape/`, or ask which. With none, name `/shape` and stop.

## Rules

- **Build the plan, nothing more.** Each step does what its line says, with the interfaces the plan gives. No refactor, rename, cleanup, option, guard, fallback, or test the step does not name. An error the plan does not handle propagates.
- **Never change the plan.** A step that cannot be done as written (an interface does not fit, a check cannot pass, the step needs something the plan does not name) stops the run: report why, and name `/shape <slug>` to change the plan. Do not work around it.
- **Tests come from the plan.** Write the test a step names, with expected values from the plan or the doc page. Do not write tests first, and do not add cases.
- **Ask nothing.** A reversible choice, make it and say so in the report. An irreversible one (deleting data, a migration of users' records, a publish) stops the run with the question.
- **Prove it.** A step is landed when its check ran green here. Quote the command and its exit code, never a summary.

## Procedure

1. **Read the plan once.** Read `docs/guide/<topic>.md` it names, and `### Commands` in `AGENTS.md` for setup and the check before commit. Run `git status --short --branch`; name uncommitted changes that are not this work's and leave them.
2. **Branch.** On the default branch, `git switch -c <slug>`; on any other branch, stay. Commit the doc page, and the `docs/README.md` line when it changed, as `docs: <topic>`, when they are not committed yet.
3. **Find what landed:** `git log --oneline -30 | grep -E '^[0-9a-f]+ step [0-9]+:'`. A step whose number appears has landed. The next step is the first one that has not.
4. **Land each step in order.** Do it here, or in one fresh subagent per step when the harness has subagents and this conversation is long. The subagent reads only the plan, `AGENTS.md`, and the code the step touches, and gets this brief:

   ```text
   Land step <n> of .scratch/shape/<slug>.md in <repo root>. Do exactly what the step says, with the interfaces the plan gives. Add nothing the step does not name: no refactor, guard, fallback, option, or extra test. When the step cannot be done as written, stop without committing and say why. Run the step's check. Stage only this step's files and commit as `step <n>: <what it changes>`. Reply in two lines: `landed <hash>` or `blocked: <why>`, then `check: <command> exit <code>`.
   ```

   Check each report against git: `git show --stat <hash>`. A check that fails goes back once with the failing lines; a second failure blocks the step.
5. **Finish.** After the last step, run the check before commit on the whole tree. On a failure, fix only what the failure names, in one more commit. Then report `git log --oneline <first step>^..HEAD`, the final check and its exit code, and anything left for a person to look at. The next step is the user's review of the diff, or `/diff-review`, then `/pr`. Do not push, and do not delete the plan: `pr` does.
