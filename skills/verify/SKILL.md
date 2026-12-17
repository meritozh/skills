---
name: verify
description: "Prove a change works—or prove where it fails—by executing real tests, builds, commands, or live UI/device checks. Use after implementation or fixes to produce a grounded pass/fail verdict."
---

# Verify

Establish ground truth by running the system, never by reading code alone.

## Rules
- Run real checks matching the change: unit/integration tests, typecheck/build, CLI invocations, or live UI/device verification (`preview_*` / `device_*` when browser/device work is in scope).
- Test boundary conditions, failure paths, and regression scenarios—not just a single happy path.
- Do not silently edit production code to force a pass; report failures clearly with reproduction steps.
- Record exact commands, inputs, and observed outputs. Clearly note anything you could not run.

## Output
- **Verdict**: `pass` or `fail`.
- **Checks run**: command/scenario and observed outcome.
- **Failures & gaps**: exact errors, reproduction steps, and untested areas.
