---
name: pr
description: "Write a pull request's title and body from its diff: a Summary with the doc page it lands and a short sketch of what changed, Evidence from checks actually run, and Merge Danger as a one-way or two-way door. Opens or updates the PR only when asked, and deletes the shape plan once the PR is open. Use when the user asks to write or update a PR description, or to open a PR for the current branch (写 PR, 开 PR, PR 描述). Not for reviewing a diff (diff-review) or building the change (go-work)."
---

# pr

Run this skill when the user ran `/pr`, or when the request matches the description. Say so in one line when you start it without `/pr`.

A PR body is read by someone who was not in the conversation. It answers three questions: what changed, does it work, what goes wrong if it does not. This skill writes the title and body; it does not review the diff or change the code.

## 1. Resolve the diff

Do not switch branches or stash. The base is the open PR's base, else the remote's default branch. Read `git diff <base>...HEAD --stat`, the hunks, and `git log <base>..HEAD --oneline`. Uncommitted changes are not in the PR: name them to the user and leave them out. Follow the repo's PR template when it has one.

## 2. Write it

**Title:** imperative, under 72 characters, in the convention `git log --oneline -20` shows. It says what the change does for its user.

```markdown
## Summary

<One sentence: what a user can do now, linking docs/guide/<topic>.md when the branch adds or changes it.>

<A sketch of what changed, from the diff: a file tree, a call tree, or a diff-shaped list of the modules touched. Real names only. Use `show-me` when it is installed.>

## Evidence

- **Checks run:** <command> exit <code>, run on <short HEAD>. <Quote only the lines that carry the result.>
- <CI on the PR, when there is one: `gh pr checks`. Zero check runs is no evidence.>
- <Not verified: <what, and why>, when something could not be run.>

## Merge Danger

**Door:** <two-way: a revert restores everything | one-way: <what cannot be undone: a migration, a deleted path, a published interface>>

**Blast Radius:** <none | module | app | consumers | users | data>, <one line on what a mistake reaches.>
```

Every claim comes from something run or read in this session. A result you did not see is not written. A number carries its run count. A change to CI, release, auth, billing, an installer, or a deletion path is named under Merge Danger and needs a human reviewer.

## 3. Deliver

Show the title and body. Then, only when the user asked to open or update the PR:

- push the branch (`git push -u origin HEAD`; never force-push unless asked);
- open it with the harness's PR tool, else `gh pr create --base <base>`, or edit the open one with `gh pr edit`;
- delete `.scratch/shape/<slug>.md` for this branch, when it exists.

Report the PR's URL.
