---
name: design
description: "UI/UX design for web, desktop, and mobile interfaces: define user job, information hierarchy, interaction states, visual direction, and concrete prototypes or UI changes. Use when designing, reworking, or reviewing screens and interaction flows."
---

# Design

Make interface decisions concrete, visual, and grounded in user flow—never vague adjectives.

## Rules
- Start from the user's primary job and the exact screen/flow context (existing design system, layout constraints, platform).
- Define structure before styling: information hierarchy, navigation/layout skeleton, and primary vs. secondary actions.
- Cover real states explicitly: default, empty, loading, error, long text/overflow, and narrow viewports.
- Commit to a clear visual direction (layout rhythm, typography scale, spacing, surface/contrast tokens, motion intent) instead of generic default dashboards.
- Make it tangible: build a focused interactive HTML prototype (render with T3 `html_preview` + `html_render` when available) or inspect live UI (`preview_*` / `device_*`) when reviewing existing screens.
- When paired with `/options`, vary the underlying layout and interaction model across directions—not just color palettes.

## Output
- **Direction**: one-line visual & UX north star and why it fits the job.
- **Structure & states**: hierarchy, key interactions, and edge-state handling.
- **Artifact**: rendered prototype, concrete spec tokens, or implemented UI change.
