---
name: project
description: "Keep this repo's AGENTS.md, with CLAUDE.md as a symlink to it: the commands, layout, and gotchas an agent cannot learn quickly from the code, built-in principles for project status, docs, commits, cleanup, and architecture, and the project's own rules. Run the full setup when the user asks to set up or refresh the repo's agent rules (初始化项目规范, 更新 AGENTS.md). Also use it, briefly, when the user states a standing rule or preference for the whole repo mid-work (以后都…, 这个项目一律…, 我们不用…): record it in one line, unless AGENTS.md already says it. Not for a choice that holds only for the current task, how a feature behaves, a personal preference, or a long-range goal."
---

# Project

Run this skill on `/project` or a request that matches the description, in one of two modes:

- **[Full run](#full-run):** `/project` alone, or a request to set up or refresh the agent rules.
- **[Capture](#capture):** `/project` with a rule in its message, or one standing rule, boundary, design preference, command, gotcha, or status change stated mid-work. Record it, then go back to the work.

Say so in one line when you start it without `/project`.

Work at the git repo root. This skill owns two sections of `AGENTS.md`: `## Repo` for facts and `## Principles` for rules. `CLAUDE.md` is a relative symlink to `AGENTS.md`.

Not for this skill: a choice for the task at hand only (follow it and write nothing); how one feature behaves or is built (`shape` writes it, `go-work` carries it out); a visual style or a screen's design (`ui-design`, in `docs/design/`); a diff review (`diff-review`), a bug (`code-bugfix`), or a whole-codebase review (`architecture-review`); a personal preference such as reply language or tone (the user's global agent file).

## What belongs in AGENTS.md

A line goes in only when all of these hold:

- **An agent would get it wrong without it.** Leave out what the README, a manifest, or a quick read of the code says.
- **It stays true for months**, unlike current bugs, sprint plans, and TODOs.
- **It is concrete.** A command, a path, a name, a limit, or a prohibition, not "write clean code".
- **No tool already enforces it.** For a rule a formatter, linter, type checker, test, CI check, or hook enforces, write the command.
- **It is short.** Put an explanation longer than three lines in `docs/` and link it.

| Part | Holds | Comes from |
| --- | --- | --- |
| Opening line | What this repo is, in one or two sentences, only when the README does not open with that | The repo |
| `### Commands` | Exact commands: setup, check before commit, one test, run, and any other an agent needs (codegen, migrate) | Manifests and CI |
| `### Layout` | Paths whose name does not say their role: generated or vendored code and how to update it, entry points, where a kind of code goes | The tree |
| `### Gotchas` | Facts that surprise: a required service or env var, code that looks dead but is loaded at runtime, a test that needs the network | The user |
| Built-in principles | Fixed text | `references/` |
| `### Project rules` | Do, do-not, and ask-before rules for this repo | The user, and migration |

The user confirms every part drawn from the repo. Not in `AGENTS.md`: what the product does (that is `docs/`), change history, plans, secrets, and anything a tool already reports.

## Built-in principles

| Heading in `AGENTS.md` | Text comes from |
| --- | --- |
| `### Project status` | [references/statuses.md](references/statuses.md) |
| `### Docs` | [references/docs.md](references/docs.md) |
| `### Commits` | [references/commits.md](references/commits.md) |
| `### Cleanup` | [references/cleanup.md](references/cleanup.md) |
| `### Architecture` | [references/architecture.md](references/architecture.md) |

Copy each reference file below its `#` heading, unchanged, under its `AGENTS.md` heading. For Project status, write the status, its two fields from that row, then the table.

Every full run syncs each built-in principle to its reference:

- Add a missing one, and replace one whose text differs. Keep the project status value unless the user changes it.
- Move a line under a built-in heading that its reference lacks to `### Project rules` once, and tell the user.

`### Project rules` holds rules the user states and rules migration carries over. Never invent one, or rewrite one unless asked.

## Capture

1. The rule must hold for every future task here ("以后都", "这个项目一律", "we never", "always"). When it may be meant for now only, ask once, with the line you would write.
2. Find its place in the table above, or `### Project status` for a change of status.
3. Already said in substance: write nothing, and name the line that covers it. It contradicts a `### Project rules` line: show both and ask which stands. It contradicts a built-in principle: ask whether this repo overrides it; a yes goes under `### Project rules`, naming the principle.
4. When a tool could check the rule (a lint rule, a test, a CI check, a hook), propose that check with the line or instead of it. Add it only when the user agrees.
5. Write one line, with the user's meaning in the file's voice. Show `git diff -- AGENTS.md` and go back to the interrupted work. Do not commit.

Without `AGENTS.md`, ask whether to run the full setup now, with this rule as its first project rule. A capture never touches built-in principles, repo facts, or `CLAUDE.md`.

## Full run

**Read** before asking anything: every agent instruction file (`AGENTS.md`, `AGENT.md`, a regular `CLAUDE.md`, `.cursorrules`, `.cursor/rules/`, `.github/copilot-instructions.md`), the opening of the README, the manifests and task runners, the CI config (the check that gates a merge is the best candidate for the check before commit), the top two levels of the tree, and tags, release config, and migrations as evidence for the project status.

**Draft** every part from that evidence, each line with its file and line or marked `ask`. Run the filter on every candidate, existing lines included. Mark an existing line whose evidence is gone `stale`, and one a tool already enforces `enforced`.

**Ask** only what the repo cannot answer, with your best guess first, at most four questions a round and three rounds. In this order, skipping what has nothing to ask:

1. Status, on a new file or when the evidence disagrees with the stored one: `startup`, `release-solo`, or `release`.
2. The check before commit, when manifests and CI name several or none.
3. Each migrated rule that contradicts a built-in principle: keep it, take the built-in, or drop it.
4. Each `stale` or `enforced` line, and each loose section such as `## Development`: drop, keep, or fold in.
5. What an agent must never touch, or must ask before doing. Offer what you found.
6. What a new contributor usually gets wrong here.
7. Anything else every agent here should know.

Never ask the user to restate the repo or approve the built-in principles. An unanswered status leaves a new file at `startup`.

**Write.** Use the names `AGENTS.md` and `CLAUDE.md`; rename `AGENT.md` or another case first. Carry each current rule from the other agent instruction files into `AGENTS.md` once: a fact into `## Repo`, a rule into the built-in principle it duplicates or into `### Project rules`. Replace text that is no longer true; do not append how a rule changed. Leave every other section as it is unless the user chose to fold it in.

**Shape.** `AGENTS.md` after a run:

```markdown
# Agent notes

<One or two sentences on what this repo is.>

## Repo

### Commands

| Purpose | Command |
| --- | --- |
| Setup | `<command>` |
| Check before commit | `<command>` |
| Test one | `<command>` |
| Run | `<command>` |

### Layout

- `<path>/`: <its role, when the name does not say it>

### Gotchas

- <a fact that surprises>

## Principles

### Project status

- **Status:** `startup`
- **Breaking changes:** <from that status row>
- **Persist data:** <from that status row>

<the table in references/statuses.md>

### Docs

<references/docs.md below its heading>

### Commits

<references/commits.md below its heading>

### Cleanup

<references/cleanup.md below its heading>

### Architecture

<references/architecture.md below its heading>

### Project rules

- <each rule the user stated or migration carried over>
```

Leave out the opening line, a row, a subsection, or the whole `## Repo` when nothing in it passes the filter. Every built-in principle is always present.

Add `.scratch/` to `.gitignore` when it is not ignored yet (`git check-ignore -q .scratch/x || echo '.scratch/' >> .gitignore`), for the files skills read back later ([references/scratch.md](references/scratch.md)).

**Link.** `CLAUDE.md` is a relative symlink to `AGENTS.md`. When it is a regular file, move its rules into `AGENTS.md` first, and tell the user what moved.

```bash
ln -sfn AGENTS.md CLAUDE.md     # relative target, replaces an old link
git ls-files -s CLAUDE.md       # mode 120000 once staged: git stores a symlink
```

On Windows without symlink support, `CLAUDE.md` is a text file holding `AGENTS.md`: say so.

**Finish.** Show `git diff -- AGENTS.md .gitignore`, or the whole file when it is new. Name each principle added, replaced, or moved to `### Project rules`, and list the lines written from evidence no question covered, so the user can strike them. Do not commit or push.
