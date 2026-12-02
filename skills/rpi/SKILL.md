---
name: rpi
description: "Turn on model routing for this T3 Code session: after it, the work of every skill goes to the model that suits what the work produces, through T3's delegate_task. Talk, decisions, and docs stay in this session; code (go-work, code-bugfix, fixes from a review) goes to sol; judgments (diff-review, batman's prosecutor, a reviewer) go to astra; candidates to choose from go to opus. Holds the table of models, how to brief each one, and how to check what comes back. It runs no step and changes no skill: the user still runs each skill. User-invoked only: use when the user runs /rpi in T3 Code."
disable-model-invocation: true
---

# rpi

User-invoked only: follow this file only when the user ran `/rpi`. Never start it yourself.

`/rpi` does no work. It sets how this session runs every skill after it: which model does each job, and how the job gets there. The skills do not change and do not know this file. Text after `/rpi` is the user's next request, handled under these rules.

Now: call `orchestrator_capabilities` once and reply with one line per model below, available or not. Without `delegate_task`, say that `/rpi` needs T3 Code, and stop.

## Who does what

Pick the model by what the job produces.

| The job produces | Model | Effort | Role |
| --- | --- | --- | --- |
| Talk with the user, and the decisions and docs that need it | this session | as set | |
| Code: a plan's steps, a bug fix, fixes from a review | `gpt-6.2-sol` | `xhigh` | `implementation` |
| Facts: a wide code read, a search, research | `gpt-6.2-sol` | `high` | `research` |
| A judgment: objections, a review, a score, a walkthrough | `gpt-6.2-astra`, or `claude-opus-5-5` when astra made what is judged | `xhigh` | `review` |
| Candidates to choose from: interface shapes, design concepts | `claude-opus-5-5` | `xhigh` | `design` |

| Skill | Where it runs |
| --- | --- |
| `go-work`, `code-bugfix`, and a request to fix review findings or change built code | Whole, as one job on the code row |
| `diff-review` | Whole, as one job on the judgment row |
| `arena` | Here. One candidate each on `gpt-6.2-astra`, `gpt-6.2-sol`, and `claude-opus-5-5`; the judge on the judgment row |
| Every other skill | Here. Each agent the skill starts (a prosecutor, a reviewer, a reader, a concept) is a job on its row |

## Sending a job

1. Say it in one line before you send: `go-work → gpt-6.2-sol`.
2. A child cannot reach the user. Settle what it would ask before you send: the slug, the base of the diff, the scope, whether a fix is authorized.
3. `delegate_task` with the row's model, effort (option `reasoningEffort` on the Codex provider, `effort` on the Claude provider), and role. `isolation: "shared"`, so the child works in this checkout and on this branch; `worktree` only where the skill gives each agent its own. Use the harness's own subagent only when it runs the row's model at the row's effort.
4. A whole skill: the brief opens with `$<skill> <arguments>` for a Codex child or `/<skill> <arguments>` for a Claude child, then the user's words unchanged, then the reply wanted: the skill's own report, cut to its verdict, the check and its exit code, and the paths it wrote. An agent a skill starts gets the brief the skill gives, unchanged.
5. A request to fix or change built code has no skill. Send one job for all the items:

   ```text
   Fix <findings <numbers> of <round file> | these changes: <the user's words>> in this checkout. For each: change only what the item needs, run the project's check, and commit as `fix: <what>`. Reply with one line per item: fixed <hash> | could not: <why>, then the check and its exit code.
   ```

6. A model the capabilities do not list stops that job. Say so, and let the user pick: another model, or here.

## Briefing each model

A skill's text is the same for every model. What differs goes at the end of the brief.

- **`gpt-6.2-sol`** carries out a brief completely, and tends to go past it: guards, options, and tests for cases nobody named. Give it the exact scope, the paths, and the check, then end with: `Add nothing this brief does not name: no type, state, stored field, module, retry, fallback, or test. When the job needs one, stop and say why.`
- **`gpt-6.2-astra`** reads strictly, and tends to keep finding rarer cases. Give it the bar, then end with: `Raise only what you read in the files, with file:line. No imagined load, input, or failure. Edit nothing.`
- **`claude-opus-5-5`** works from a goal. Give it the goal, the constraints, and what done looks like. Do not give it steps.

## What comes back

- A reply is a claim. Check a code job against `git log --oneline <default branch>..HEAD`, and a review against the file it wrote. Do not read the diff or the logs here.
- Relay the reply as it came, naming the model that ran it.
- A blocked job goes to the user with the child's reason. Do not retry it on another model, and do not work around it here.
- A child gets none of this file and does its job itself.
- No job pushes, merges, or opens a PR. `pr` does that, in this session, when the user runs it.
