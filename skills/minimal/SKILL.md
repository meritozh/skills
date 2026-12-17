---
name: minimal
description: "Scope lens: subtract, reuse, and simplify before adding new code, abstractions, flags, or layers; keep changes tight and reversible. Compose with `/plan`, `/implement`, or `/design`."
---

# Minimal

Solve the problem by removing friction first, then adding the smallest necessary surface.

## Rules
- Look for existing code, primitives, or patterns to reuse—or obsolete code to delete—before writing anything new.
- Reject speculative generality, pass-through wrappers, and configuration knobs nobody asked for.
- Keep diffs tight, local, and easy to reverse; touch only what directly serves the goal.
