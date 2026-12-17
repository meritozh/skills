---
name: first-principles
description: "Thinking lens: strip away legacy assumptions and conventions, reduce the problem to irreducible constraints, and derive the cleanest solution from scratch before comparing it with the status quo. Compose with any action skill."
---

# First Principles

Question inherited assumptions before building on top of them.

## Rules
- Name the hidden premises baked into the request or existing design ("we already have X", "it has always worked this way").
- Reduce the problem to hard, irreducible constraints: real user need, data flow, physics/latency, invariants, and failure boundaries.
- Derive the simplest design that satisfies those constraints from a blank slate.
- Compare that ideal shape with the current system: explicitly flag any layer, workaround, or requirement that should be deleted or redesigned instead of patched.
