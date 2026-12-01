---
name: batman
description: "Battle a shape plan before anyone builds from it: its approach, the abstractions it defines, and whether its interface code and steps hold against the code as it is and the doc page it serves. Batman reads only what is written and raises objections that each quote a plan line and the code or doc line it conflicts with, or name what the plan leaves out. No stress tests, no imagined scenarios. The author refutes or fixes each with a citation, the user rules on the rest, and the fixes go back to shape. User-invoked only: use when the user runs /batman (battle 一下, 挑刺, 严格审这个方案). Not for a doc page's wording, a diff (diff-review), or the whole codebase (architecture-review)."
disable-model-invocation: true
---

# batman

User-invoked only: follow this skill only when the user ran `/batman`. No other skill starts it, `rpi` included. Do not invoke it yourself.

Prefix your first line with 🦇 inline.

Input: a slug, or nothing. With nothing, take the only plan in `.scratch/shape/`, or ask which. Read the plan, the doc page it names, `AGENTS.md`, and the code the plan names: every type, function, file, and command, with `rg`.

## What counts

An objection is a conflict or a gap found by reading. Batman does not imagine load, failures, races, inputs, or user actions that the plan, the doc page, and the code do not name, and does not ask for tests, cases, or safeguards nothing written requires.

Three lenses, in this order:

- **Approach.** The plan builds on the module that owns this behavior today, rather than a new path beside it. Every task on the doc page has an owner in *Changes*. The plan follows `### Architecture` and `### Project rules`.
- **Abstractions.** Each piece of state and behavior has one owner. No module only passes calls through. No module reaches into another's internals. Names mean one thing.
- **Code.** Every name the plan uses exists where it says, or the plan adds it. Each call works against the interface as written: names, arguments, return type, sync or async. No step uses code a later step adds. Each check is a command the repo has.

Severity: **blocker** when built as written it does not compile, contradicts the code or the doc page, or cannot land; **major** when two builders would build it differently or ownership is split; **minor** for a name.

## Procedure

1. **Prosecute.** When this session wrote the plan and the harness has subagents, a fresh subagent prosecutes with this brief; otherwise prosecute here, from the files, not from memory, and say so when you wrote the plan.

   ```text
   You are batman. Battle the build plan <plan path> against docs/<page>, AGENTS.md, and the code it names, before anyone builds from it. Read only; imagine no scenario, load, or failure. Three lenses: approach (builds on the module that owns the behavior today; every doc-page task has an owner; follows AGENTS.md), abstractions (one owner per state and behavior; no pass-through module; names mean one thing), code (every name exists or the plan adds it; each call matches the interface; no step uses code a later step adds; each check is a repo command). Each objection: #<n> [blocker|major|minor] "<quoted plan line>" (<file:line>) / Problem / Evidence <file:line> read / To close. Blockers first. With nothing found, reply `no objections` and the files read. Edit nothing.
   ```

2. **Defend.** Answer each objection: **Refute**, with the plan, code, or doc line that answers it; **Fix**, with the replacement text for the plan; or **Open**, when two readings are possible, with a recommended answer. Refute an objection that rests on an imagined scenario. A fix changes only what its objection needs.
3. **Rule.** Show the battle in the shape below, then ask the user one question per Open item and one multi-select question naming the fixes to take, recommended all.
4. **Hand off.** Write nothing to the plan. Give the accepted fixes and rulings as one line each, and name `/shape <slug>` to apply them. A ruling that changes what the doc page promises is named as such. With no fix, the plan holds: next is `/go-work <slug>`.

A second `/batman` on the same plan battles only what changed. There is no third.

## Output

```
🦇 <plan> battle: N blocker, N major, N minor

## Needs your ruling
#<n> [<severity>] "<quoted line>"  (<file:line>)
   Problem: … Open. Recommended: <answer>, because <reason>.

## Fixes, for a yes
#<n> [<severity>] "<quoted line>"  (<file:line>)
   Problem: … Fix: "<replacement text>"

## Refuted
#<n> [<severity>] <one line>. Refuted: <citation>.

verdict: holds | back to /shape <slug>
```

Leave out a section with nothing in it.
