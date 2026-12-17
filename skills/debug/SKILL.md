---
name: debug
description: "Root-cause debugging: establish a tight reproduction first, narrow the fault with direct evidence, fix the underlying cause rather than the symptom, and pin it with a regression test. Use when something errors, crashes, regresses, or behaves unexpectedly."
---

# Debug

Reproduce first, prove the root cause, then make the minimal durable fix.

## Rules
- Establish a fast, deterministic reproduction (failing test, command, or trace) before changing production code.
- Narrow the fault with targeted observation—logs, state dumps, stack traces, or bisection—not blind trial-and-error edits.
- State a falsifiable hypothesis and confirm it explains *all* observed symptoms before coding a fix.
- Fix the root cause rather than masking symptoms (e.g., no silent catch-all fallbacks or arbitrary sleeps).
- Add or update a regression test that fails before the fix and passes after.

## Output
- **Reproduction**: exact command or steps that triggered the bug.
- **Root cause**: verified mechanism with `path:line` evidence.
- **Fix & verification**: files changed and before/after check results.
