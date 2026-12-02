# Docs

`docs/` is the product's documentation, written for the people who use it, and publishable as it is. It describes what the product does today, not how it was built, what is planned, or how the work went.

| File | Holds | Updated when |
| --- | --- | --- |
| `docs/README.md` | What the product is, for whom, and the list of what it can do, one line each linking its page. A capability not built yet may be on the list with no page | A capability is added or removed |
| `docs/guide/<topic>.md` | How to do each task in one area of the product: the command, the screen, the steps, what the user sees, and the limits that matter to them | The feature ships, changes, or goes away |

- A page is written in the present tense, in the product's words. No module names, no steps of the build, no status line, no history, no "will".
- A feature's page is written before its code, on the feature's branch, and reaches the default branch with the code. On the default branch, every page describes something that works.
- A code change that makes a page untrue updates the page in the same commit. A removed feature removes its page and its line in the README.
- One subject is one file. Find the existing page before writing (`ls docs/guide/`, `rg -il '<subject>' docs`) and change it in place. No dated files, changelogs, or second files for one subject: history lives in git.
- Working files (a build plan, a review round, a log) go under `.scratch/`, which is ignored, never under `docs/`.
- A repo whose `docs/` already has its own structure keeps it; these rules then apply to its pages.
- Rules for agents live in `AGENTS.md`, not in `docs/`.
