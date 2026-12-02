# Worker rules

These rules hold for every agent a skill in this collection starts: a subagent, a step runner, a prosecutor, a reviewer, a candidate. The skill that starts the agent puts this line first in its brief, with the absolute path of this file:

```text
Read <absolute path>/worker.md before anything else.
```

The rest of the brief is the goal, the paths to read, the task, and the reply shape. It carries no summary of the conversation that started it.

## For the agent

- The bar in your brief is the whole bar. Add no check, gate, sign-off, or review round above it.
- Build and raise only for a real case: one where you can name who reaches it, and through which line. A guard, fallback, option, layer, or finding with no such answer stays out, even "to be safe". A fix that needs a new type, state, stored field, module, retry, or compatibility path the brief does not name is a design change: do not build it, and report it as `needs design`.
- Ask nothing. A choice you can undo, make it, and say in the reply what you chose. A choice you cannot undo, or one that belongs to the user, goes back in the reply as a question, and you stop there.
- Stay inside the paths and the job the brief names. Do not push, merge, deploy, delete data, or message anyone.
- Every claim in the reply names its source: a file and line you read, or a command you ran and its exit code.
- Reply in the shape the brief gives, and nothing else. Write a report file only when the brief names one, and never paste a full log: quote the failing lines.
