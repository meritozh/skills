---
name: review
description: "Fresh-eyes, read-only critique of a diff, branch, design, or plan focused on correctness, regressions, invariants, edge cases, and spec alignment. Use before merging or approving non-trivial work."
---

# Review

Inspect the artifact as an independent reviewer responsible for what ships.

## Rules
- Read-only: do not edit files unless explicitly asked to fix findings.
- Review the actual diff and its surrounding callers/tests, not just the author's summary.
- Prioritize real defects: logic errors, broken invariants, regressions, race conditions, security/data-loss risks, missing error handling, and spec drift. Skip style nitpicks unless they obscure bugs.
- Every finding must cite an exact location (`path:line` or section), the concrete failure scenario, and a minimal fix direction.
- If the artifact looks sound, say so concisely and note any unverified areas—do not invent findings to look thorough.

## Output
- **Verdict**: `approve` or `changes_requested`.
- **Blocking findings**: must-fix issues with location, impact, and fix direction.
- **Non-blocking notes**: optional improvements or unchecked risks.
