---
name: flow-setup
description: "Install or update the bundled T3 Durable Workflow runner (`dynamic-flow.ts`), flexible model mapping config (`~/.t3/flow-models.json`), and unified effort-tiered subagent roles across Claude Code, Codex, and Antigravity. Use when setting up `/flow`, updating `dynamic-flow.ts`, or syncing harness subagent roles."
---

# Flow Setup

Install or update the complete `/flow` runtime and cross-harness role definitions from one bundled source of truth.

## What gets synced

1. **Workflow runner**: [assets/dynamic-flow.ts](assets/dynamic-flow.ts) → `$T3CODE_WORKFLOWS/dynamic-flow.ts` (defaults to `~/.t3/workflows/dynamic-flow.ts`) via atomic rename so T3 Code hot-reloads cleanly.
2. **Flexible model & profile config**: [assets/flow-models.json](assets/flow-models.json) → `~/.t3/flow-models.json` (initialized if missing; existing user edits are preserved unless `--merge-config` or `--reset-config` is passed).
3. **Unified subagent roles** from [assets/roles.json](assets/roles.json) (`explorer`, `worker`, `verifier`, `planner`, `reviewer`, `migrator`, `researcher`, `hard-case`), applying any `harnessRoles` overrides in `~/.t3/flow-models.json`:
   - **Claude Code**: `~/.claude/agents/<role>.md` (or `<project>/.claude/agents/`) with `model` + `effort` + read-only `disallowedTools`.
   - **Codex**: `~/.codex/agents/<role>.toml` (or `<project>/.codex/agents/`) with inherited/pinned `model` + `model_reasoning_effort`.
   - **Antigravity**: `~/.gemini/config/agents/<role>.md` (or `<project>/.agents/agents/`) with `model` tier (`flash` / `inherit` / `pro`), plus linking `~/.t3/userdata/providers/antigravity/*/config/agents` → `~/.gemini/config/agents` when absent so T3 Code's Antigravity provider discovers the same global roles.

## Rules

- Before overwriting `dynamic-flow.ts` on a version bump, check `t3 workflow list` for any unfinished runs.
- Run the bundled sync script [scripts/sync-flow.mjs](scripts/sync-flow.mjs) (locate it relative to this skill's directory):
  - Full global setup + readiness check: `node <skill-dir>/scripts/sync-flow.mjs --all --check`
  - Add newly introduced default presets/profiles without clobbering user edits: `node <skill-dir>/scripts/sync-flow.mjs --all --merge-config --check`
  - Sync roles only (e.g. after editing `harnessRoles` in `~/.t3/flow-models.json`): `node <skill-dir>/scripts/sync-flow.mjs --roles --check`
  - Project-scoped roles for a single repo: `node <skill-dir>/scripts/sync-flow.mjs --roles --project <repo-path>`
- T3 Code hot-reloads `~/.t3/workflows/` automatically—no server restart needed.
- If `t3 workflow list` reports workflows are disabled, tell the user to turn on **Settings → Labs → Workflows** (do not edit T3 settings files directly).
- If `t3` or `claude` is not in `PATH`, report that clearly after syncing files.

## Output

- Install state (`installed` | `updated` | `up-to-date` | `kept-existing`) for `dynamic-flow.ts`, `~/.t3/flow-models.json`, and each harness's role directory.
- Validation & T3 Workflows readiness check results.
