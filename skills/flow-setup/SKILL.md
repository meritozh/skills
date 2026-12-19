---
name: flow-setup
description: "Install or update the bundled T3 Durable Workflow runner (`dynamic-flow.ts`) into `~/.t3/workflows/` (or `$T3CODE_WORKFLOWS`) and verify T3 Code Workflows readiness. Use when setting up `/flow` on a machine or updating `dynamic-flow.ts`."
---

# Flow Setup

Install or update the `dynamic-flow` T3 Durable Workflow runner bundled with this skill.

## Rules
- Resolve the target directory as `$T3CODE_WORKFLOWS` when set, otherwise `~/.t3/workflows`.
- Source file is this skill's bundled [assets/dynamic-flow.ts](assets/dynamic-flow.ts).
- Create the target directory if missing (`mkdir -p`), then compare and install via atomic rename (`cp assets/dynamic-flow.ts <target>/.dynamic-flow.ts.tmp && mv <target>/.dynamic-flow.ts.tmp <target>/dynamic-flow.ts`) so T3 Code's directory watcher reliably hot-reloads the file (report `installed`, `updated`, or `up-to-date`).
- T3 Code hot-reloads `~/.t3/workflows/` automatically—no server restart needed.
- Before overwriting `dynamic-flow.ts` with a version bump, check `t3 workflow list` for unfinished runs if removing an older version.
- Verify readiness with `t3 workflow list`:
  - If `t3` reports workflows are disabled, tell the user to turn on **Settings → Labs → Workflows** (do not edit T3 settings files directly).
  - If `t3` is not in `PATH`, report that clearly after copying the file.

## Output
- Target path and install state (`installed` | `updated` | `up-to-date`).
- T3 Workflows readiness check result (and action needed if disabled).
