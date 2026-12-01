# Defend the real case

Apply when you add a guard, a fallback, a retry, an option, or a layer; when you raise a case that someone should handle, in code, in a review, or in a doc; and when you fix one.

There is no perfect design. Someone can always imagine one more case, and every defense costs code, a test, and a reader's attention. A fix for a rare case is new code, and the next review finds a rarer case inside it. So a case earns a defense only when it is real, and it gets the smallest defense that holds.

- A case is real when you can name who reaches it and how: the caller or entry point (`file:line`) that passes that input, or the user and the action in the doc. A user reaches a case through the product's own ways in, one action at a time, at any moment: a click, a command, quitting the app, unplugging a drive. Its scale and its users are the ones the project has, as `AGENTS.md`, the README, and the code show.
- A case is not real when it needs an input that no caller passes, a caller that nobody wrote, a load or a number of users the project does not have, two independent failures at once, or a trusted dependency (the language, the database, the OS) that breaks its own contract. It is not real either when it needs the code paused at a chosen line, or another program changing the same files at a chosen moment, unless the project names that program and a user meets that moment in normal use. Examples: a null check on an argument that every caller passes from a typed value, a lock on a file that one process writes, two users editing at once in a single-user CLI, a directory swapped between a scan and its callback.
- A case that needs state the work does not target belongs to the work that does. A first import into an empty library does not decide what happens to the books already in a full one; its doc says so in `Not this`.
- Data an older build wrote is a real case only when `### Project status` in `AGENTS.md` says persisted data must migrate (`release-solo`, `release`). Under `startup` the data may be reset, so an older build's data gets no check, branch, error, or test.
- Validate where outside input enters: a user, the network, a file, the environment. Inside the code, trust the callers and the types.

Handle a real case on the lowest rung that holds:

1. **Known limit.** One line in the doc's `Not this` or the review's risks, and no code.
2. **Refuse.** Detect the case, say so to the user, and change nothing.
3. **Narrow.** Take away the path that reaches the case: when the source is a link, offer skip and not delete, instead of following every link through it.
4. **Change in place.** Fix the lines involved, with no new type, state, stored field, or module.
5. **New mechanism.** A traversal, a quarantine, a receipt, a retry, a fallback, a compatibility path. This is a design change: the user decides it, and it goes into the feature doc or the spec before any code does.

- For a case off the main path, recommend rung 1, or rung 2 when the case would lose or expose the user's data.
- A fallback that hides a failure is worse than the failure. Let the failure show where someone will see it.

The test: who hits this case, and through which line? With no answer, leave it out. With one, take the lowest rung that holds.
