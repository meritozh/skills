---
name: prototype
description: "Build throwaway code that answers one design question: a single self-contained HTML file that pushes a state model or business logic through the cases that are hard to reason about on paper, or several structurally different UI variants on one route, switched by a ?variant= param and a floating bar. Records the verdict and keeps the prototype on a throwaway branch, out of the main line. Use when the user wants to check whether a state model or logic holds up, or to see what a UI could look like before committing to it (做个原型, 试一下这个状态机, 出几版界面看看). Not for production code, a shaped feature (shape, go-work), or a screen's visual design (ui-design)."
---

# prototype

Run this skill when the user ran `/prototype`, or when the request matches the description. Say so in one line when you start it without `/prototype`.

A prototype is throwaway code that answers one question by running, instead of arguing it. Its verdict goes to the skill that owns the decision: `shape` for how a feature behaves or is built, `architect` for a module's shape. This skill does not edit `docs/`.

## The question picks the form

Write the question in one sentence, then:

- **"Does this logic or state model hold up?"** → [references/logic.md](references/logic.md): one HTML file the user double-clicks, which a non-developer can drive.
- **"What should this look like?"** → [references/ui.md](references/ui.md): several structurally different variants on one route, switched by `?variant=` and a floating bar.

Ask when the question could be either. With no user around, take the one that fits the surrounding code and state the assumption at the top of the prototype.

## Rules

- **Marked as throwaway.** It sits next to the module or page it is for, with `prototype` in its file or route name, in the project's own routing and file conventions.
- **One command to run,** or one file to open.
- **No persistence.** State lives in memory. When the question is about storage, use a scratch file or database named `PROTOTYPE-wipe-me`.
- **No polish.** No tests, no error handling beyond what keeps it running, no abstractions.
- **The state shows.** After every action, and on every variant switch, the full relevant state is on screen.
- **The product's words.** Labels, states, and actions use the terms the product's docs use, not the code's internal names.

A dev server you start logs to `.scratch/prototype/<slug>/server.log` ([references/scratch.md](references/scratch.md)).

## When it has answered

1. **The verdict:** the question and the answer in two or three lines, from what the prototype was seen doing, not from what its code should do.
2. **The branch.** Keep the prototype out of the main line, without stashing, resetting, or discarding anything of the user's:

   ```bash
   git switch -c prototype/<slug>
   git add <the prototype's files only>
   git commit -m "Prototype: <the question>" -m "Verdict: <the answer>"
   git switch -
   ```

   Ask before staging a file that mixes the user's changes with prototype code. Do not push unless asked. Stop the dev server you started and delete `.scratch/prototype/<slug>/`.
3. **The hand-off:** name `shape` or `architect`, with the verdict and the branch. Prototype code is rewritten, not merged; the pure logic module of a logic prototype is the exception.

## Report

```
question:  <one sentence>
branch:    logic / UI, <path or URL>, run with <command>
verdict:   <the answer> / open
captured:  prototype/<slug> at <hash> / not yet
next:      <skill that takes the decision>
```
