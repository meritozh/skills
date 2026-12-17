---
name: agents-md
description: "Initialize or iterate a repository's `AGENTS.md` and maintain `CLAUDE.md` as a relative symlink to it (`CLAUDE.md -> AGENTS.md`). Use when setting up agent rules for a repo, refreshing stale project instructions, or recording a new standing repo rule mid-work (初始化 AGENTS.md, 更新项目规范, 以后这个项目一律…)."
---

# AGENTS.md

Keep `AGENTS.md` as the single, concise source of truth for repo-level agent instructions, with `CLAUDE.md` symlinked to it.

## Modes
- **Init / refresh**: Inspect the repo first (manifests, scripts, CI, layout, existing `AGENTS.md` / `CLAUDE.md`). Record only high-signal facts an agent cannot infer quickly from code: exact build/test/lint commands, key layout or ownership boundaries, non-obvious gotchas, and standing repo rules.
- **Iterate**: When a new standing rule or hard-won lesson emerges, update `AGENTS.md` in place—add one crisp line, merge duplicates, and delete rules that no longer match the codebase.

## Rules
- Never put one-off task decisions, personal preferences, changelogs, generic coding platitudes, or full directory dumps in `AGENTS.md`.
- Every command, file path, and invariant written into `AGENTS.md` must be verified against the actual repo.
- Always keep `CLAUDE.md` as a relative symlink to `AGENTS.md` (`ln -s AGENTS.md CLAUDE.md`).
- If `CLAUDE.md` exists as a regular file, merge any unique, still-valid rules into `AGENTS.md` first, then replace `CLAUDE.md` with the symlink—never drop content silently.
- Optimize for token efficiency: keep `AGENTS.md` short, direct, and easy to scan.

## Output
- Summary of rules added, updated, or removed in `AGENTS.md`.
- Confirmation that `CLAUDE.md -> AGENTS.md` symlink is intact.
