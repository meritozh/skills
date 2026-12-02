---
name: shape
description: "Turn an idea into something a builder can land: the product doc page for the feature, written in docs/guide/ as if the feature already exists, and a build plan in .scratch/shape/<slug>.md with the modules, the interface code, and at most six steps. Reads the code first, asks one question at most (the scope), and decides the rest itself. A goal bigger than one feature becomes a list of features in docs/README.md, each shaped on its own. Use when the user wants the project to do something new or different and nothing is written yet (做个功能, 加一个, 改成, 目标是). Not for a bug (code-bugfix), a screen's look (ui-design), or building (go-work)."
---

# shape

Run this skill when the user ran `/shape`, or when the request matches the description. Say so in one line when you start it without `/shape`.

Shape produces two files and nothing else:

- **The product doc page**, `docs/guide/<topic>.md`: what a user can do and how, written for the user of the product, in the present tense, as if the feature exists. This is the only thing that stays in the repo.
- **The build plan**, `.scratch/shape/<slug>.md`: the modules, the interface code, and the steps. It lives until the PR is open, then it is deleted. It is never committed.

Shape decides. It does not ask the user to decide what the code can tell it, and it does not add cases, limits, or safeguards nobody asked for. The feature is the main path the user named; a rare case gets one line under *Not covered* in the plan, not a behavior.

## 1. Read

Read, in this order, and stop when you know enough to write:

1. `AGENTS.md`, its `### Commands`, `### Architecture`, and `### Project rules`.
2. `docs/README.md` and the `docs/guide/` page that covers this area, when they exist.
3. The code the feature touches: the entry points, the module that owns the behavior today, its callers, its tests. `rg` the names the user used.

Do not read `.scratch/` of other runs, and do not research what the code does not touch.

## 2. Size it

- **One feature:** a user can do one new thing, and the plan fits six steps. Go on.
- **Several features:** write them as a list under a new heading in `docs/README.md`, one line each, the first one usable on its own. Show the list, then shape the first one. Each later one is its own `/shape`.
- **No feature:** a bug is `code-bugfix`; a change a user never meets, such as a dependency upgrade, skips the doc page and gets only a plan.

Ask the user at most once, only when the size is a real choice: three scopes, from the smallest that is useful, recommended, to the one the user described. Say what each one leaves out. Every other choice (a name, a default, where a button goes, which of two equal designs) you make, and write in one line in the plan's *Decisions*.

## 3. Write the product doc page

`docs/guide/<topic>.md`, or the existing page when one covers this area: change that page in place. The page is end-user documentation:

```markdown
# <What the user does, as a verb phrase>

<One paragraph: what this lets the user do and when they would use it.>

## <Each task, as a heading>

<How to do it: the command, the screen, the steps a user takes, what they see.>

## Limits

<What it does not do, when that matters to the user. Leave out the section when nothing does.>
```

Write it for the product's users, in the product's words. No module names, no steps of the build, no status, no history, no "will". A new page gets one line in `docs/README.md`'s list of capabilities. When `docs/` has its own structure already, follow it instead.

For a feature with a screen, name the screen and what is on it. The look is `ui-design`'s, which the user may run before the build.

## 4. Write the build plan

`.scratch/shape/<slug>.md`. Read the code before every claim in it: every name in the plan exists, or the plan adds it.

```markdown
# <slug>

Doc: docs/guide/<topic>.md
Scope: <the scope picked, one line>

## Changes

<Each module touched, one line: path, what it owns, what changes.>

## Interfaces

<The new or changed types and functions, as real code in the project's language, with a one-line comment each. Only what another module calls.>

## Data

<Each stored record added or changed, its shape, and what happens to existing records. Leave out when nothing is stored.>

## Steps

1. <One change, one commit.> Check: `<command>`
2. ...

## Decisions

- <A choice made here, in one line, with the reason.>

## Not covered

- <A case left out on purpose.>
```

Rules for the steps: six at most; each leaves the build green and is checked by one command the repo has; no step calls code a later step adds; a step that adds a behavior adds its test in the same step when the project tests that layer. More than six steps means the scope is too big: cut it, or split the feature in two.

## 5. Report

Show the doc page path, the plan path, the steps as one line each, and the scope. The next step is the user's review of both files, or `/batman <slug>`, then `/go-work <slug>`. Do not commit.
