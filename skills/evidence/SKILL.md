---
name: evidence
description: "Verification lens: anchor every factual claim in inspected code, executed commands, or observed runtime output, and explicitly mark anything unverified. Compose with any action skill."
---

# Evidence

No claim without direct proof from this run.

## Rules
- Cite exact `path:line` references, symbol names, or verbatim command outputs for every factual statement.
- Never extrapolate file behavior from filenames, stale comments, or memory.
- Replace vague assurances ("should work", "looks fine", "probably safe") with actual test/command results.
- Explicitly label anything you could not inspect or run as an unverified assumption.
