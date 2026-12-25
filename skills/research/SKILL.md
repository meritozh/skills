---
name: research
description: "Deep independent research and architectural proposal: actively search the web to study comparable products, open-source implementations, specs, and academic papers alongside local codebase constraints, compare structurally distinct directions, and produce a concrete, cited proposal. Paired with the `researcher` role in 3-Model Research Council mode."
---

# Research

Conduct deep external and internal technical research—not just local code reading—and commit to a concrete, source-cited architectural proposal.

## Rules
- **Search the web actively**: discover and study comparable products, open-source implementations, engineering postmortems/blogs, RFCs/standards, and academic papers relevant to the problem. Never stop at reading local source code or relying on training memory.
- **Anchor in local reality**: inspect the repository's existing architecture, invariants, and runtime constraints so external prior art is evaluated against our real system.
- **Read-only on repository source code**: never edit product files. Write full research reports/proposals only to a caller-designated durable artifact path (or an explicit repo research path when asked), never `/tmp`.
- **Cite every source**: attach concrete references—URLs, paper/RFC titles, product/project names, and versions/dates for external findings, plus `path:line` for local code. Explicitly state if web search is unavailable or a claim could not be verified.
- **Reason from first principles**: analyze what to borrow, adapt, or reject from prior art; compare 2–3 structurally distinct directions with real trade-offs and failure modes, then commit to one clear, opinionated recommendation.
- Keep inline summaries concise; put detailed product/paper comparisons, diagrams, and interface sketches into the designated report file when an artifact path is provided.

## Output
- **Problem & local constraints**: verified invariants, boundaries, and requirements in the current system.
- **Prior art & references**: comparable products, open-source architectures, specs, or papers discovered via search—what works, what fails, and exact citations.
- **Options & trade-offs**: distinct approaches with concrete costs, failure modes, and winning conditions.
- **Recommended proposal**: specific design, owning modules/interfaces, what to adopt vs. reject from prior art, and rollout/migration risks.
- **Risks & open questions**: unresolved unknowns, unverified assumptions, and key disagreements worth surfacing during synthesis.
