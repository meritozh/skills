---
name: arena
description: "Run several independent candidates at the same task in parallel, each in its own worktree or directory, then judge them against a rubric fixed before any of them started, with a cross-judge from another model family when the harness has one; pick the strongest as the base, graft the best parts of the others into it by hand, and verify the result. Use when the user runs /arena or asks to throw a task into the arena, or when one attempt at a non-trivial artifact (a design, an interface, an algorithm, a document) would lock in the wrong shape. Costs one agent per candidate plus a judge. Not for a small change, a bug (code-bugfix), or a design one sketch can settle (architect)."
disable-model-invocation: true
---

# arena

User-invoked only: follow this skill only when the user ran `/arena`. Do not invoke it yourself.

Several candidates take the same brief, apart from each other. A rubric written before any of them starts picks the base, and the best parts of the rest are grafted in by hand. Before launching, say how many agents will run: each one builds its own picture of the code from scratch.

Files the candidates, the judge, and you all read go in `.scratch/arena/<slug>/` ([references/scratch.md](references/scratch.md)).

## Frame

- **The brief** is the same for every candidate: the goal, the constraints, the files to read first, and what done looks like.
- **The rubric** is three to six criteria you can grade on this task, written now, before any output. One criterion is always what a candidate adds beyond the brief: an option, a layer, or handling for a case the brief does not name counts against it ([principles/defend-the-real-case.md](principles/defend-the-real-case.md)). Candidates see the brief, never the rubric.
- **The seats.** Three by default, never fewer than two, rarely more than five. Each is a fresh agent, never this session. When the harness offers other model families, seat one candidate on each. Otherwise run your own model several times and give each seat a different structural direction as one added line: where the state lives, where the boundary falls, who calls whom. The user's named directions take the seats when they want those compared.
- **The places.** No two candidates share one. For code, a detached worktree: `git worktree add --detach "${TMPDIR:-/tmp}/arena-<slug>-<n>" HEAD`. Otherwise `.scratch/arena/<slug>/candidate-<n>/`. A worktree sees only commits: when the task depends on uncommitted work, ask whether to commit it first.

## Fan out

Launch every candidate at once, each with:

```text
Read <absolute path of this skill's directory>/references/worker.md before anything else.

<the brief from Frame>

Work only in <path>. Produce the artifact there. For code, make one local commit in that worktree.
Then write <repo>/.scratch/arena/<slug>/rationale-<n>.md: the shape you chose in three to five lines, the alternatives you considered, and why you rejected each.
Reply with the path, the commit hash if any, and one line on the shape.
```

With fewer than two candidates left, stop and report.

## Judge

One read-only judge, on a model family other than yours when the harness offers one. Its brief starts with the worker line, then gives the brief, the rubric, and the candidate paths labelled only `candidate-1` to `candidate-N`, never by the model that made them. It writes a score per criterion per candidate, a line of evidence for each (`file:line` or a quote), and a recommended base, to `.scratch/arena/<slug>/judge.md`. When no judge can run, or it shares a model with a candidate, say so.

## Pick, graft, verify

- **Pick.** Read every candidate and its rationale yourself, and score each criterion with evidence. Then compare with the judge. Where you disagree, read the judge's evidence for that criterion, decide, and name the criterion. On a tie, take the smaller interface, then the smaller change.
- **Graft.** Take from each losing candidate what is worth porting, usually one or two things. Fold each in by hand, as if the base had the idea from the start. Do not paste blocks across. Candidates that converged on one shape need no graft. Candidates that diverged wildly mean the brief was too loose: tighten it and ask before a second run.
- **Land.** Bring the base into the user's tree without committing (`git cherry-pick --no-commit <hash>`, or copy the files), then make the grafts there.
- **Verify** the result yourself: run the code and its tests, render the page, read the output. A candidate's own report is not proof.
- **Clean up.** Remove every worktree this run added (`git worktree remove --force <path>`, then `git worktree prune`), and `.scratch/arena/<slug>/` once the user no longer wants the losing candidates.

## Output

One synthesized artifact, uncommitted in the user's tree unless they asked for a commit, and this note:

```
base:        candidate-<n> (<seat>), because <rubric terms>
judge:       <seat>: agreed / disagreed on <criterion> / skipped (why)
grafts:      <what> from candidate-<m>; ...
rejected:    <what> from candidate-<k>, because <why>
shape:       converged / diverged; dropouts: none / <which>
verify:      <command> -> pass / fail
candidates:  <paths>, removed / kept until <when>
```
