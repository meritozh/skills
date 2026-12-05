# Notices

Every skill in this repository is maintained here. Some adapt work from other projects; each of those keeps the upstream license in its own directory, as listed below.

Original files in this repository (the catalog, CLI, skills, and docs) are MIT. See `LICENSE`.

`skills/diff-review/` is an adaptation of `check` from [tw93/Waza](https://github.com/tw93/Waza), Copyright (c) 2026 Tw93, MIT, and of `code-review` from [mattpocock/skills](https://github.com/mattpocock/skills), Copyright (c) 2026 Matt Pocock, MIT. See `skills/diff-review/LICENSE`. The review surface is the diff. A fixed-point review adds the two-axis standards and spec pass.

`skills/code-bugfix/` is an adaptation of `hunt` from [tw93/Waza](https://github.com/tw93/Waza), Copyright (c) 2026 Tw93, MIT, and of `diagnosing-bugs` from [mattpocock/skills](https://github.com/mattpocock/skills), Copyright (c) 2026 Matt Pocock, MIT. See `skills/code-bugfix/LICENSE`. A tight red loop comes before any hypothesis or product change.

`skills/ui-design/` is an adaptation of [oil-oil/oil-ui](https://github.com/oil-oil/oil-ui), Copyright (c) 2026 oil-oil, MIT. See `skills/ui-design/LICENSE`. The adaptation moves working files to `.scratch/ui-design/` and finished design docs to `docs/design/`, drops the update check and the hand-off to oil-ui-pro, and routes user questions and prose through this collection's skills. `assets/fonts/instrument-serif/` is Instrument Serif under the SIL Open Font License; see its `OFL.txt`. `assets/vendor/alpine.min.js` is Alpine.js, MIT.

`skills/architect/` and `skills/arena/` are adaptations of `architect` and `arena` from pstack in [cursor/plugins](https://github.com/cursor/plugins), Copyright (c) 2026 Lauren Tan, MIT, with the pstack principle skills they name (laziness-protocol, redesign-from-first-principles, prove-it-works, separate-before-serializing-shared-state) folded into the text. See each skill's `LICENSE`. The Cursor model list and runner slugs are replaced by whatever subagents and models the harness offers.

`skills/show-me/` is an adaptation of `show-me` from [humanlayer/skills](https://github.com/humanlayer/skills), Copyright (c) 2026 HumanLayer, MIT. See `skills/show-me/LICENSE`. It adds a published-Markdown destination so other skills can invoke it.

`skills/prototype/` is an adaptation of `prototype` from [mattpocock/skills](https://github.com/mattpocock/skills), Copyright (c) 2026 Matt Pocock, MIT. See `skills/prototype/LICENSE`. `LOGIC.md` and `UI.md` became `references/logic.md` and `references/ui.md`.

`skills/pr/` is an adaptation of `pr` from [mattpocock/skills](https://github.com/mattpocock/skills), Copyright (c) 2026 Matt Pocock, MIT, which credits `show-me` by Dex Horthy of HumanLayer. See `skills/pr/LICENSE`. The upstream copy of the show-me catalog is gone: the Summary visual comes from invoking this repo's `show-me` skill.

`shared/principles/`, copied into the skills that `catalog.json` lists under `shared` as `principles/<name>.md` with `principles/LICENSE`, adapts the `principle-*` skills and the reply, delegation, and skill-authoring rules of `poteto-mode` from [backnotprop/pstack](https://github.com/backnotprop/pstack), Copyright (c) 2026 Lauren Tan, MIT. `shared/references/worker.md` adapts its `worker.md`. The code-shape principles were left out, because `references/architecture.md` already holds them. Only the principles a skill still links are kept; show-the-evidence and cap-the-loop are new.

`skills/technical-writing/` and `skills/unslop/` are adaptations of `technical-writing` and `unslop` from [backnotprop/pstack](https://github.com/backnotprop/pstack), Copyright (c) 2026 Lauren Tan, MIT. See each skill's `LICENSE`. `technical-writing` adds the table of this collection's docs and their modes, the rules that keep them from reading as records or roadmaps, and the anchors other skills read. `unslop` is renumbered without gaps and adds Chinese patterns.

`skills/meoz/` and `skills/meoz-market/` are the official packages from meoz.cn (猫爪) and t.meoz.cn (猫头鹰), synced in as-is. The upstream packages have no LICENSE. Sources: https://meoz.cn/docs/agent and https://t.meoz.cn/docs/agent.
