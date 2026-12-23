# Agent notes

`skills/` holds the published collection of atomic skills. Each skill is short, self-contained, and execution-location independent (works inline or inside T3 Code `delegate_task` / `T3.agent` runs).

- Keep each skill's frontmatter `name` matching its directory name, and quote `description` when it contains `: ` or ` #` (max 1024 chars).
- When adding, renaming, or removing a skill under `skills/`, update `.claude-plugin/marketplace.json`, `skills.sh.json`, and the table in `README.md`.
- `skills/flow-setup/assets/dynamic-flow.ts` is the bundled T3 Durable Workflow runner: keep it erasable TypeScript using Effect v4 / T3 globals only (never `import` from `effect`).
- Keep `BUILTIN_FLOW_MODELS` in `skills/flow-setup/assets/dynamic-flow.ts` aligned with `skills/flow-setup/assets/flow-models.json`, and keep `skills/flow-setup/assets/roles.json` as the single source of truth for harness subagent roles.
- Install globally via `npx skills add . -g -y`, then sync workflow runner, `~/.t3/flow-models.json`, and harness roles via `node skills/flow-setup/scripts/sync-flow.mjs --all --check`.
