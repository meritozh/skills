---
name: diff-review
description: "Reviews only the diff: a PR, uncommitted changes, or a change since a fixed point. Standards against the repo and a smell baseline, spec against the originating issue. User-invoked only: use when the user runs /diff-review on a diff before merge. Not for a whole-codebase review, root-cause debugging, shipping, or prose."
disable-model-invocation: true
---

# Diff review

User-invoked only: follow this skill only when the user ran `/diff-review`. No other skill starts it. Do not invoke it yourself.

Prefix your first line with 🥷 inline. Do not trigger a host built-in `/review` from here.

Find what would hurt after this diff merges. The surface is the changed hunks, the untracked files that belong to the change, and a sibling only when the diff fixes one instance of a shape. Other files are context, not findings. A bug is `code-bugfix`, the whole codebase is `architecture-review`, an unshaped change is `shape`.

For "review since X", a pinned commit, branch, or tag, or "standards versus spec", follow [references/two-axis.md](references/two-axis.md) in place of the review below. The rules here still hold.

## Rules

- **Report only.** Never edit, commit, push, comment, merge, or close anything. The review writes only its round files.
- **The worktree is the user's.** Modified, staged, and untracked files are reviewed, never moved, hidden, cleaned, or discarded. No `git switch`, `checkout`, `reset --hard`, `clean`, `stash`, or `gh pr checkout`. Read a PR's files with `git fetch origin pull/<n>/head:refs/tmp/pr-<n>` and `git show refs/tmp/pr-<n>:<path>`. For a clean tree, build in `git worktree add --detach "$TMPDIR/review-wt" HEAD` and remove it after.
- **Pin what you reviewed.** Infer the base from the request; ask ([references/asking.md](references/asking.md)) only when two plausible bases would change the verdict. Record the base and head SHAs and the file list. When `HEAD` or the worktree moves during the review, read again before signing off. Name any file left unread.
- **Only the real case.** A finding names the input or state that triggers it and the caller or entry point that delivers it. A trigger no caller reaches, or one that needs a load or concurrency the project does not have, is not a finding ([principles/defend-the-real-case.md](principles/defend-the-real-case.md)).
- **Risk follows paths, not size.** A diff that touches CI, release or signing, an updater, auth, billing, an installer, privilege, or a deletion path needs a human maintainer's review, named in the sign-off.
- **Say how you know.** Run the project's own check for the changed surface and report its exit status and failing lines; with none documented, `bash <skill-base-dir>/scripts/run-tests.sh` from the target root finds a candidate. For a PR, read CI with `gh pr checks <n>`: zero check runs means nothing was verified. With no runnable check, write "based on reading the code", never "verified".

## The review

1. **Context.** Fill [references/project-context.md](references/project-context.md) from the repo's public files: verification commands, generated and protected files, risk paths. A documented project exception wins over this skill, and the report names it.
2. **Depth.** Say which, from `git diff --shortstat`:

   | Depth | Size | Who reviews |
   | --- | --- | --- |
   | Quick | under 100 lines, 1 to 5 files; static content at any size | you |
   | Standard | 100 to 500 lines, or 6 to 10 files | you, plus the specialists whose trigger matches |
   | Deep | over 500 lines, over 10 files, or auth, payments, or data mutation | you, all specialists, and the adversarial pass |

   Specialists follow [references/persona-catalog.md](references/persona-catalog.md). Never write "no issues" while a reviewer you started is pending.
3. **Scope.** Label the diff against its stated goal: **on target**, **drift**, or **incomplete**. A changed file or new public surface that does not trace to the goal is drift. So is a new setting, flag, or command with no real user split behind it. List as `removable` each new file, option, fallback, layer, or abstraction the change still holds without, and each guard, catch, or retry for a case no caller reaches. When findings cluster on one cause, give a route verdict first (keep, adjust, replace) instead of a list of patches.
4. **Hunks.** Read each hunk's callers and consumers, and the commit message: a deliberate change is not a regression. When the diff fixes one instance of a shape, sweep for the others (`rg -n '<signature>' .`; keep the path, or `rg` reads stdin). Work the sections of [references/review-patterns.md](references/review-patterns.md) and [references/release-surfaces.md](references/release-surfaces.md) whose trigger the diff contains.

**Hard stops.** Any of these blocks merge:

- **Destructive auto-execution:** a step marked safe or automatic that changes user-visible state without confirmation.
- **Source and distribution out of sync:** generated or bundled outputs not rebuilt, a new file missing from the built archive, version fields that disagree.
- **Injection and secrets:** SQL, shell, or a path built from input at an entry point; a credential hardcoded, logged, or committed.
- **Dependency surprise:** a new dependency or bump the goal does not need.
- **Unguarded safety sink,** as the project context lists them.
- **Hollow verifier:** a check that passes without running the real path.

## Findings

Every finding has all four, or it is dropped or made advisory:

1. The exact `file:line`.
2. The trigger, and the caller or entry point (`file:line`) that delivers it.
3. Evidence that callers and consumers were read. A guess is not a finding.
4. A severity a senior reviewer would raise in a real PR. CRITICAL and HIGH also say why existing guards (validation, types, an upstream catch) do not prevent it, or they are MEDIUM at most.

| Severity | Meaning |
| --- | --- |
| CRITICAL | Data loss, a security hole, or a broken main path as soon as it merges |
| HIGH | Wrong behavior on a realistic input |
| MEDIUM | Wrong on an edge case a caller reaches, or makes the next change risky |
| LOW | Advisory |

```
[HIGH] src/sync/upload.ts:88  retry after a timeout re-sends with a new idempotency key
Trigger: the first POST commits but times out; the retry creates a second row.
Guards (read): the key is generated inside the loop (line 82), so the server cannot dedupe.
Check: fake server that commits then times out once; expect exactly one row.
```

Dropped: "Consider adding error handling to `upload()`." No line, no trigger, no consequence.

Dropped: "`loadConfig(path)` crashes when `path` is null." Both callers pass a path that argument parsing already checked. No caller reaches the trigger.

Dropped: "`scan()` keeps a stale entry when the storage directory is replaced before its callback returns." Reaching it needs the scan paused at a chosen line while another program swaps the directory. No user action gets there.

Zero findings against a stated surface is a complete review. Never pad.

## Report

Open with the verdict and the base..head reviewed. Then findings by bug class, highest severity first, each class listing every site. Issues the diff did not introduce go in a separate `pre-existing` list, outside the verdict.

Write each round to `.scratch/diff-review/<slug>/round-<n>.md`, where `<slug>` is the branch name with `/` replaced by `-` ([references/scratch.md](references/scratch.md)). A first round removes older round files there.

From the second round, the review checks the fixes, and three rounds is the most ([principles/cap-the-loop.md](principles/cap-the-loop.md)):

- Review only the new diff, at Standard depth at most. Read the earlier round files, and never re-report a finding.
- For each fix: it closes its finding, and the main path still works.
- A new finding only when it is CRITICAL, or when the fixes broke something that worked before them. Every other case the fix code reaches is one line under `risks`.
- Whatever the fixes added that no finding's ruling asked for goes under `removable`, naming the finding it answers.

```
status:        review only / blocked on <what>
reviewed:      <base-sha>..<head-sha>, plus N dirty or untracked files
size:          N files (+X -Y), depth quick / standard / deep
risk:          none / <paths>: human review needed
scope:         on target / drift: <what> / incomplete: <what>
removable:     none / <what>
risks:         none / <one line per real case left as a known limit>
user-visible:  none / <entry, UI, copy, or behavior changed>
findings:      N critical, N high, N medium, N low; N pre-existing
sibling sweep: N sites checked / not applicable
specialists:   security, architecture / none
doc debt:      none / <invariant not yet written down>
verification:  <command> -> pass / fail / not run (why)
```
