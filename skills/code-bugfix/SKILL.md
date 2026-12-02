---
name: code-bugfix
description: "Finds the root cause with a tight red loop before any fix. Use when something errors, crashes, regresses, is slow, or used to work. Not for a diff review, a whole-codebase architecture review, or new features."
disable-model-invocation: true
---

# Code bugfix

User-invoked only: follow this skill only when the user ran `/code-bugfix`. Do not invoke it yourself.

Prefix your first line with 🥷 inline.

Find the root cause with a loop that goes red on the bug, before any fix. A diff review is `diff-review`, the whole codebase is `architecture-review`, and a change to how the product looks is `ui-design`.

## Rules

- **Authorization.** "Diagnose", "investigate", "why", "look into", "排查", "看看" mean report only. Change product code only when the request says fix, change, implement, or optimize. That never includes a push, a publish, or anything destructive. Commit when asked, or locally after each verified step when the repo's `AGENTS.md` has a Commits principle.
- **No fix before the cause is named.** Until then, add only a test, a harness, or a probe.
- **Current evidence wins.** Memory, old notes, and earlier fixes are leads. The code, the logs, and the repro as they are now override them.
- **Redaction.** Replace every secret in a command, output, or capture with `<REDACTED>`. Quote only the lines that carry the signal.
- **Three failed hypotheses, or the same symptom after a fix:** stop, re-read the execution path from the start, and hand off in the shape below. Never restart more than twice without new evidence.

## The hunt

1. **A loop.** One command, already run, that drives the bug path, asserts the user's exact symptom, gives the same verdict every run, takes about two seconds, and needs no human: a failing test, an HTTP or CLI script, a headless browser script, a replayed capture, a throwaway harness, a bisection or differential run. Pin time, randomness, the filesystem, and the network. For a flake, raise the rate until it is debuggable and count failures over many runs. A human in the loop is the last resort: copy [scripts/hitl-loop.template.sh](scripts/hitl-loop.template.sh). When no loop can be built, stop, list what you tried, and ask for an environment, a redacted capture, or permission to add temporary instrumentation.

   ```bash
   # exits 1 while the bug exists, 0 once fixed
   curl -s "localhost:3000/api/orders/42" | jq -e '.total == 118.00'
   ```

2. **Red, then small.** Watch the loop fail the way the user described; a different failure is a different bug. Cut inputs, callers, config, and steps until removing anything more turns it green.
3. **Hypotheses.** Three to five, ranked, each falsifiable: "if X is the cause, changing Y makes the bug disappear." Each explains every symptom. Show the list, then test without waiting.
4. **The cause.** Run the probe that would fail if the top hypothesis were wrong, one variable at a time. Tag every temporary log with one prefix, such as `[DEBUG-a4f2]`. The step is done when you can write "I believe the root cause is [X] because [evidence]", where X is a file, function, line, or condition, and the evidence is a command and its output or a line read in this session.
5. **The fix,** as the smallest change that removes the cause, with no unrelated refactor. Turn the shrunk repro into a test that is seen red on the unfixed code and green on the fix. Prove the red run without touching the shared worktree:

   ```bash
   git worktree add --detach "$TMPDIR/red" HEAD      # unfixed code
   cp <new-test-file> "$TMPDIR/red/<same-path>"
   (cd "$TMPDIR/red" && <test-command>)              # must fail, for the right reason
   git worktree remove --force "$TMPDIR/red"
   ```

   When no seam can go red, say the module shape prevents locking it down. Do not write a test that cannot fail. The fix commit names the winning hypothesis.
6. **Siblings.** Search for the shape that produced the bug (`rg -n '<signature>' .`; keep the path, or `rg` reads stdin), and mark every match: same bug (fixed), safe (why), or unsure (ask). Also when the user says "举一反三".
7. **The real runtime.** Before calling it fixed: the loop is green, the runtime state shows the path ran, the narrow test or build passes, and for UI, rendering, or generated artifacts, the real thing was opened and looked at. When that is impossible here, hand off the exact screen, command, or artifact to check. Remove every `[DEBUG-...]` line and throwaway harness.

A log or bisect output you will search twice goes to `.scratch/code-bugfix/<slug>/` ([references/scratch.md](references/scratch.md)). A hunt that ends blocked, or carries over, writes `state.md` there: the loop command, each hypothesis with its status, and each failed fix with its premise. Delete the directory when the status is resolved.

## Special cases

When a row matches, read it before building the loop.

| Trigger | Read |
| --- | --- |
| "以前是好的", "used to work", "broke after update", a known good version | Bisect, below |
| Same issue after a fix, a "good" screenshot, "it was right before" | Reference mode, below |
| Beachball, not responding, freeze on tab switch, first-open lag | Native App Freeze Mode in [references/logging-techniques.md](references/logging-techniques.md) |
| Fails only under make, CI, cron, or a test runner | Runner-Only Failures in the same file |
| PDF, page breaks, print layout, font rendering | [references/rendering-debug.md](references/rendering-debug.md) |
| IME, composition events, cursor drift, emoji splitting, encoding | [references/ime-unicode.md](references/ime-unicode.md) |
| A second fix for the same class, a runtime-state smell, or a diagnosis that does not fit | [references/failure-patterns.md](references/failure-patterns.md) |

**Bisect.** Read `git diff <good>..HEAD -- <suspect path>` first, and bisect when the delta is too large to read. Never bisect in a dirty checkout:

```bash
git worktree add --detach "$TMPDIR/bisect" HEAD
cd "$TMPDIR/bisect"
git bisect start <bad> <good>
git bisect run ./repro.sh                          # exit 0 good, 1 bad, 125 skip
git bisect reset
cd - && git worktree remove --force "$TMPDIR/bisect"
```

**Reference mode.** List every symptom in the user's words. Name the reference (last good commit, old build, fixture, screenshot), define the pass or fail check before editing, then name the exact delta to it. Pure taste about the product's look, with no broken path, is `/ui-design`: say so and stop.

## Output

Open with one plain line: the outcome, and whether changes are committed.

```
Root cause:       <what was wrong, file:line>
Fix:              <what changed, file:line>
Loop:             <command> red → green
Regression guard: <test file:line, seen red> / none: <why no seam exists>
Tests:            <suite command> N passed, N failed
Sibling sweep:    N sites checked: N fixed, N safe / not run: <why>
Runtime check:    <screenshot, state, or command> / handed off: <what to check>
```

Status: **resolved**, **resolved with caveats** (name them), or **blocked**.

**Handoff when blocked:** the symptom in one sentence; the premise the hypotheses shared; each hypothesis, how it was tested, and why it was ruled out; the evidence collected, redacted; what is still unknown; and the next step, naming any access, tool, or context the user must supply.
