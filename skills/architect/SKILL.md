---
name: architect
description: "Design the shape of a non-trivial change before writing code: trace every part of the system it touches, sketch two different shapes as real types, signatures, and module boundaries, pick the one where each piece of state has one owner, each task has one way to do it, and callers need to know least, then write that skeleton and stay with the implementation, redesigning instead of patching when workarounds repeat. Use when the user runs /architect or asks to architect or design a change before coding (先设计再写, 设计一下结构). Not for a feature with a shape plan (shape, go-work), a large or contested design (arena), a question that has to be felt (prototype), or a whole-codebase review (architecture-review)."
disable-model-invocation: true
---

# architect

User-invoked only: follow this skill only when the user ran `/architect`. Do not invoke it yourself.

Make the shape of a change a choice before any code: two shapes, one pick on stated grounds, a skeleton, then an implementation held to that skeleton until it is done or proves wrong.

Not here: a feature that gets a doc page and a build plan is `shape`. A question that has to be felt, not argued, is `prototype`. The whole codebase is `architecture-review`. A large or contested design (it crosses several subsystems, more than one module could own the state, or a wrong shape is expensive to undo) is `/arena`: name it and stop.

## What to produce

1. **The trace.** A few lines: each piece of state the change touches, and the module that owns it today. Read the code, and `### Architecture` and `### Project rules` in `AGENTS.md`.
2. **Two shapes** that differ in structure: where the state lives, where a boundary falls, or who calls whom. Not one shape and a strawman. Draw both in the same form, so they compare line by line: the module tree with new and changed files marked, the types and signatures as real code with bodies left out, and the call tree of the main path. Use `show-me` when it is installed.
3. **The pick,** judged in this order:
   1. One owner per piece of state.
   2. One way to do each task.
   3. Callers need to know least.
   4. The rules in [references/architecture.md](references/architecture.md), and the repo's `### Project rules`, which win.
   5. On a tie, the smaller change.

   Say the pick in one line, and why the other shape lost, in those terms. When the user is here, they confirm it. When neither shape passes 1 and 2, the trace missed something. When the user asked only for a design, stop here.
4. **The skeleton.** The picked shape as code, before any behavior: files, types, signatures, and stub bodies that fail loudly. It passes the project's type check or build.
5. **The implementation,** filled in here or by subagents that each get their own files. Each subagent brief starts with `Read <absolute path of this skill's directory>/references/worker.md before anything else.`

## Holding the shape

- A signature has to change: say whether the sketch was wrong or the implementation took a shortcut, and fix that one.
- A workaround appears (a flag threaded through layers, a special case for one caller, a second copy of a fact, a cast to get past a type): the first is a note. The second of the same kind means the shape is wrong.
- A wrong shape is redesigned, not patched: sketch the new one, pick again, move every caller to it, and delete the old shape in the same pass.

Done means the stubs are gone and the project's own checks pass, run in this session.

## Report

```
trace:      <state> -> <owner>; ...
shapes:     A <one line>; B <one line>
pick:       A / B, because <terms of the pick>; the other lost on <criterion>
redesigns:  none / <what forced it, and the new shape in one line>
deviations: none / <signature that changed from the sketch, and why>
checks:     <command> -> pass / fail / not run (why)
```
