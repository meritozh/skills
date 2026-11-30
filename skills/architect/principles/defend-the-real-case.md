# Defend the real case

Apply when you add a guard, a fallback, a retry, an option, or a layer, and when you raise a case that someone should handle: in code, in a review, or in a doc.

There is no perfect design. Someone can always imagine one more case, and every defense costs code, a test, and a reader's attention. So a case earns a defense only when it is real.

- A case is real when you can name who reaches it and how: the caller or entry point (`file:line`) that passes that input, or the user and the action in the doc. Its scale and its users are the ones the project has, as `AGENTS.md`, the README, and the code show.
- A case is not real when it needs an input that no caller passes, a caller that nobody wrote, a load or a number of users the project does not have, two independent failures at once, or a trusted dependency (the language, the database, the OS) that breaks its own contract. Examples: a null check on an argument that every caller passes from a typed value, a lock on a file that one process writes, two users editing at once in a single-user CLI.
- Validate where outside input enters: a user, the network, a file, the environment. Inside the code, trust the callers and the types.
- Handle a real case in the cheapest way that works: a refusal with a message, a limit, or the error left to propagate. A retry, a fallback, or a recovery path needs its own real case.
- A fallback that hides a failure is worse than the failure. Let the failure show where someone will see it.
- When a defense costs more than the failure it prevents, name the risk in one line. Do not build the defense, and do not raise the case as a finding.

The test: who hits this case, and through which line? With no answer, leave it out.
