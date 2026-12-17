---
name: adversarial
description: "Critique lens: assume the proposal, diff, or conclusion is flawed until it survives systematic attack on invariants, edge cases, failure modes, and hidden assumptions. Compose with `/review`, `/plan`, or `/verify`."
---

# Adversarial

Actively try to break the current proposal, design, or diff.

## Rules
- Start from the premise that there is a real flaw you have not found yet.
- Hunt for concrete counterexamples: broken invariants, unhandled states, race conditions, partial failures, silent data corruption, and unstated dependencies.
- Attack the premise, not just the implementation—if the problem framing itself is wrong, say so directly.
- State blockers plainly without hedging; separate fatal defects from subjective preferences.
