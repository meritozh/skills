# Medium Tier (`delegate_task`)

Keep orchestration lightweight inside the current thread:

1. **Resolve routes & preview**: read `~/.t3/flow-models.json` (and `<project>/.t3/flow-models.json` if present) to resolve each role (and `roles.researcher.council` if running a council) under the active `profile`. Show a compact 3–5 line preview before dispatching (skip confirmation if the user already asked to proceed):

```text
Dispatch: Medium (in-thread delegate_task · profile: <active-profile>)
1. planner   /plan       [<resolved preset · effort>]  scope boundaries & steps (+minimal)
2. worker    /implement  [<resolved preset · effort>]  code change (parallel edits use isolation: "worktree")
3. verifier  /verify     [<resolved preset · effort>]  tests & live checks (+evidence) ∥ reviewer /review [<resolved preset · effort>] (+adversarial)
Proceed, or adjust any role/profile?
```

2. **Check capabilities once**: call `orchestrator_capabilities` once per thread before the first `delegate_task`, then pass the resolved `providerInstanceId`, `model`, and provider-native effort option (`effort` / `reasoningEffort` / `thought_level`).
3. **Isolation & cross-provider review**: use `isolation: "worktree"` for parallel code-editing children. When `roles.reviewer.crossProviderFallback` is configured in the active profile, keep `reviewer` on a different provider from the implementer.
4. **Keep fixes tight**: fix small review findings directly in the current thread instead of spawning another delegate; only spawn a new `delegate_task` for substantial fixes or fresh re-reviews.
5. **Safeguard / refusal handling**: if a child hits an upstream refusal, safety-classifier/`safeguard` error, or silent empty output, check `safeguardFallbacks` in `~/.t3/flow-models.json` (see [safeguard.md](safeguard.md)): if a configured fallback exists and has not been used yet in this flow, automatically retry once on the downgraded model and keep that downgrade for all remaining steps of this flow; otherwise **fail fast**—do not re-dispatch the same prompt verbatim, report the error, and wait for prompt or model adjustment.
