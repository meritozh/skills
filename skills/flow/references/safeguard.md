# Strict Safeguard Fallback (`claude-opus-5-6` → `claude-opus-5-5`)

`claude-opus-5-6` has an especially strict upstream safeguard classifier that can produce false-positive refusals on benign engineering tasks. Both Medium and Large tiers handle this via `safeguardFallbacks` in `~/.t3/flow-models.json` (`claudeAgent/claude-opus-5-6` → `claudeAgent/claude-opus-5-5`), keeping the exact same role `effort` and `ultracode` settings.

## Proactive risk pre-judgment (before dispatch)

If the resolved dispatch graph is expected to invoke `claude-opus-5-6` **and** the task carries elevated false-positive safeguard risk, preemptively downgrade to `claude-opus-5-5` for the entire flow (and note the preemptive downgrade in the dispatch preview):

- Security, authentication, vulnerability analysis, exploit/pentest tooling, reverse engineering, DRM/obfuscation, anti-bot/scraping, credential handling, or low-level kernel/memory manipulation
- Aggressive red-team or `/adversarial` critique prompts touching security, abuse, or bypass terminology
- Codebases or fixtures dealing with content moderation, safety classifiers, refusal handling, or sensitive corpus text
- Any project or thread that already triggered a safeguard refusal on `claude-opus-5-6` earlier in the session

**How to apply proactively:**
- **Large (`dynamic-flow`)**: pass `"safeguardMode": "preemptive"` at the top level of the workflow payload.
- **Medium (`delegate_task`)**: substitute the configured `safeguardFallbacks` target (`claude-opus-5-5`) for all `claude-opus-5-6` steps in this flow.
- For ordinary coding/architecture tasks with no risk signals, keep the default route.

## Reactive auto-downgrade (mid-flow trigger)

If a node running `claude-opus-5-6` triggers a refusal/safeguard or silent empty-output safeguard failure during a flow:

- **Large (`dynamic-flow`)**: default `safeguardMode: "auto"` automatically retries that node once on `claude-opus-5-5`, applies the downgrade to **all remaining nodes in the current run**, and pushes a non-blocking `[dynamic-flow event: model-downgraded]` notice. If `claude-opus-5-5` also refuses, it fail-fast stops (`node-refusal`).
- **Medium (`delegate_task`)**: do **not** retry the same prompt on `claude-opus-5-6`; automatically downgrade that retry and all remaining `claude-opus-5-6` steps in the current flow to `claude-opus-5-5` (keeping the same effort). If `claude-opus-5-5` also refuses, fail fast and report to the user.
