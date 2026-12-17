import { existsSync, readdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const { workflow, step, agent, ask, stop, title, tags } = T3;

const ActionName = Schema.Literals([
  "explore",
  "plan",
  "design",
  "implement",
  "verify",
  "review",
  "debug",
  "write",
]);

const PresetName = Schema.Literals(["opus", "sonnet", "astra", "carbon", "neon"]);

const ModelOptionSpec = Schema.Struct({
  id: Schema.String,
  value: Schema.String,
});

const ModelSpec = Schema.Struct({
  instanceId: Schema.String,
  model: Schema.String,
  options: Schema.optional(Schema.Array(ModelOptionSpec)),
});

const NodeSpec = Schema.Struct({
  id: Schema.String,
  action: ActionName,
  lenses: Schema.optional(Schema.Array(Schema.String)),
  task: Schema.String,
  inputsFrom: Schema.optional(Schema.Array(Schema.String)),
  preset: Schema.optional(PresetName),
  model: Schema.optional(ModelSpec),
  ultracode: Schema.optional(Schema.Boolean),
  workspace: Schema.optional(Schema.Literals(["root", "worktree"])),
  baseRef: Schema.optional(Schema.String),
  startFromOrigin: Schema.optional(Schema.Boolean),
  runtimeMode: Schema.optional(
    Schema.Literals(["full-access", "auto", "auto-accept-edits", "approval-required"]),
  ),
  interactionMode: Schema.optional(Schema.Literals(["default", "plan"])),
  timeout: Schema.optional(Schema.String),
});

const ExpandedStageSpec = Schema.Struct({
  id: Schema.String,
  mode: Schema.optional(Schema.Literals(["serial", "parallel"])),
  concurrency: Schema.optional(Schema.Number),
  nodes: Schema.Array(NodeSpec),
});

const StageSpec = Schema.Struct({
  id: Schema.String,
  kind: Schema.Literals(["agents", "ask", "expand", "loop"]),
  // agents
  mode: Schema.optional(Schema.Literals(["serial", "parallel"])),
  concurrency: Schema.optional(Schema.Number),
  nodes: Schema.optional(Schema.Array(NodeSpec)),
  // ask
  title: Schema.optional(Schema.String),
  choices: Schema.optional(Schema.Array(Schema.String)),
  inputsFrom: Schema.optional(Schema.Array(Schema.String)),
  timeout: Schema.optional(Schema.String),
  // expand
  planner: Schema.optional(NodeSpec),
  confirm: Schema.optional(Schema.Boolean),
  askTitle: Schema.optional(Schema.String),
  // loop
  maxRounds: Schema.optional(Schema.Number),
  checks: Schema.optional(Schema.Array(NodeSpec)),
  fix: Schema.optional(NodeSpec),
});

const FlowPayload = Schema.Struct({
  title: Schema.String,
  project: Schema.String,
  goal: Schema.String,
  tags: Schema.optional(Schema.Array(Schema.String)),
  skillsDir: Schema.optional(Schema.String),
  defaultUltracode: Schema.optional(Schema.Boolean),
  stages: Schema.Array(StageSpec),
});

const NodeOutput = Schema.Struct({
  status: Schema.Literals(["done", "needs_changes", "blocked"]),
  summary: Schema.String,
  artifacts: Schema.optional(Schema.Array(Schema.String)),
});

const ExpandOutput = Schema.Struct({
  status: Schema.Literals(["done", "blocked"]),
  summary: Schema.String,
  nextStages: Schema.Array(ExpandedStageSpec),
});

type ResolvedModel = {
  instanceId: string;
  model: string;
  options?: Array<{ id: string; value: string | boolean }>;
};

const MODEL_PRESETS: Record<string, ResolvedModel> = {
  opus: {
    instanceId: "claudeAgent",
    model: "claude-opus-5-5",
    options: [{ id: "effort", value: "high" }],
  },
  sonnet: {
    instanceId: "claudeAgent",
    model: "claude-sonnet-5-5",
    options: [{ id: "effort", value: "medium" }],
  },
  astra: {
    instanceId: "codex",
    model: "gpt-6.3-astra",
    options: [{ id: "reasoningEffort", value: "high" }],
  },
  carbon: {
    instanceId: "antigravity",
    model: "gemini-4-carbon",
    options: [{ id: "thought_level", value: "high" }],
  },
  neon: {
    instanceId: "antigravity",
    model: "gemini-4-neon",
    options: [{ id: "thought_level", value: "high" }],
  },
};

const ROLE_DEFAULTS: Record<string, ResolvedModel> = {
  explore: {
    instanceId: "antigravity",
    model: "gemini-4-neon",
    options: [{ id: "thought_level", value: "medium" }],
  },
  design: MODEL_PRESETS.neon,
  plan: MODEL_PRESETS.opus,
  implement: MODEL_PRESETS.astra,
  debug: MODEL_PRESETS.astra,
  verify: MODEL_PRESETS.sonnet,
  review: MODEL_PRESETS.opus,
  write: MODEL_PRESETS.sonnet,
};

function stripFrontmatter(markdown: string): string {
  return markdown.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n*/, "").trim();
}

function readSkillsMap(preferredDir?: string): Record<string, string> {
  const dirs = [
    preferredDir,
    join(homedir(), ".agents", "skills"),
    join(homedir(), ".claude", "skills"),
  ].filter((d): d is string => Boolean(d));

  const map: Record<string, string> = {};
  for (const dir of dirs) {
    if (!existsSync(dir)) continue;
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (!entry.isDirectory() || map[entry.name]) continue;
      const skillFile = join(dir, entry.name, "SKILL.md");
      if (!existsSync(skillFile)) continue;
      map[entry.name] = stripFrontmatter(readFileSync(skillFile, "utf8"));
    }
  }
  return map;
}

function resolveModel(
  node: {
    action: string;
    preset?: string;
    model?: ResolvedModel;
    ultracode?: boolean;
  },
  lastImplementerInstanceId?: string,
  defaultUltracode?: boolean,
): ResolvedModel {
  let base: ResolvedModel;
  if (node.model) {
    base = node.model;
  } else if (node.preset && MODEL_PRESETS[node.preset]) {
    base = MODEL_PRESETS[node.preset];
  } else {
    const roleDefault = ROLE_DEFAULTS[node.action] ?? MODEL_PRESETS.sonnet;
    // Keep review cross-provider from the implementer for genuine fresh eyes.
    if (node.action === "review" && lastImplementerInstanceId === roleDefault.instanceId) {
      base = roleDefault.instanceId === "claudeAgent" ? MODEL_PRESETS.astra : MODEL_PRESETS.opus;
    } else {
      base = roleDefault;
    }
  }

  const options: Array<{ id: string; value: string | boolean }> = (base.options ?? []).map((o) => ({
    id: o.id,
    value: o.value,
  }));
  if (base.instanceId === "claudeAgent") {
    const filtered = options.filter((o) => o.id !== "ultracode");
    filtered.push({ id: "ultracode", value: node.ultracode ?? defaultUltracode ?? false });
    return { instanceId: base.instanceId, model: base.model, options: filtered };
  }
  return options.length > 0
    ? { instanceId: base.instanceId, model: base.model, options }
    : { instanceId: base.instanceId, model: base.model };
}

type StoredResult = {
  status: string;
  summary: string;
  artifacts?: ReadonlyArray<string>;
};

function selectInputs(
  results: Record<string, StoredResult>,
  inputsFrom?: ReadonlyArray<string>,
): Array<[string, StoredResult]> {
  if (!inputsFrom || inputsFrom.length === 0) return [];
  if (inputsFrom.includes("*")) return Object.entries(results);
  const out: Array<[string, StoredResult]> = [];
  for (const key of inputsFrom) {
    if (results[key]) out.push([key, results[key]]);
  }
  return out;
}

function buildBrief(opts: {
  goal: string;
  node: {
    id: string;
    action: string;
    lenses?: ReadonlyArray<string>;
    task: string;
    inputsFrom?: ReadonlyArray<string>;
    ultracode?: boolean;
  };
  skillsMap: Record<string, string>;
  results: Record<string, StoredResult>;
  extraInstruction?: string;
}): string {
  const { goal, node, skillsMap, results, extraInstruction } = opts;
  const skillNames = [node.action, ...(node.lenses ?? [])];
  const skillBlocks = skillNames.map((name) => {
    const body = skillsMap[name];
    return body ? `### Skill: ${name}\n${body}` : `### Skill: ${name}\nFollow the \`/${name}\` skill.`;
  });

  const boundaryLines = [
    "- You are a single atomic node inside a T3 `dynamic-flow` run. Stay focused on this node's scoped task.",
    "- Synchronous, non-conflicting subagents that finish within your turn (e.g., read-only research helpers, or disjoint edits inside your own isolated worktree) are fine.",
    "- Do not invoke `/flow`, start another workflow, launch cross-turn async `delegate_task` waits, or spawn editing subagents that could contend on a shared workspace.",
  ];
  if (node.ultracode) {
    boundaryLines.push("- Ultracode was explicitly enabled for this node; stay within your assigned workspace and scope.");
  }

  const sections = [
    `# Goal\n${goal}`,
    `# Node (${node.id} · ${skillNames.join(" + ")})\n${node.task}`,
    `# Execution Boundary\n${boundaryLines.join("\n")}`,
    `# Atomic Skills\n${skillBlocks.join("\n\n")}`,
  ];

  const prior = selectInputs(results, node.inputsFrom);
  if (prior.length > 0) {
    const formatted = prior
      .map(([id, res]) => {
        const files = res.artifacts?.length ? `\nArtifacts: ${res.artifacts.join(", ")}` : "";
        return `## ${id} [${res.status}]\n${res.summary}${files}`;
      })
      .join("\n\n");
    sections.push(`# Prior Outputs\n${formatted}`);
  }

  if (extraInstruction) {
    sections.push(`# Output Contract\n${extraInstruction}`);
  } else {
    sections.push(
      `# Output Contract\nReturn structured JSON with:\n- status: "done" | "needs_changes" | "blocked"\n- summary: concise, evidence-backed result for downstream nodes\n- artifacts: optional list of key file paths, branch names, or URLs`,
    );
  }

  return sections.join("\n\n");
}

function buildWorkspace(node: {
  workspace?: "root" | "worktree";
  baseRef?: string;
  startFromOrigin?: boolean;
}) {
  if (node.workspace !== "worktree") return { type: "root" as const };
  const ws: { type: "worktree"; baseRef?: string; startFromOrigin?: boolean } = {
    type: "worktree",
  };
  if (node.baseRef) ws.baseRef = node.baseRef;
  if (node.startFromOrigin !== undefined) ws.startFromOrigin = node.startFromOrigin;
  return ws;
}

export default workflow(
  "dynamic-flow",
  {
    version: 1,
    payload: FlowPayload,
    asks: {
      gate: "Workflow gate",
      expand: "Approve dynamic stages",
      loop: "Loop resolution",
    },
  },
  Effect.fn(function* (payload) {
    yield* title(payload.title);
    if (payload.tags && payload.tags.length > 0) {
      yield* tags([...payload.tags]);
    }

    const skillsMap = yield* step(
      "load-skills",
      { returns: Schema.Record(Schema.String, Schema.String) },
      Effect.gen(function* () {
        return readSkillsMap(payload.skillsDir);
      }),
    );

    const results: Record<string, StoredResult> = {};
    let lastImplementerInstanceId: string | undefined = undefined;

    const runNode = (
      stepName: string,
      node: {
        id: string;
        action: string;
        lenses?: ReadonlyArray<string>;
        task: string;
        inputsFrom?: ReadonlyArray<string>;
        preset?: string;
        model?: ResolvedModel;
        ultracode?: boolean;
        workspace?: "root" | "worktree";
        baseRef?: string;
        startFromOrigin?: boolean;
        runtimeMode?: "full-access" | "auto" | "auto-accept-edits" | "approval-required";
        interactionMode?: "default" | "plan";
        timeout?: string;
      },
      extraInputs?: Record<string, StoredResult>,
    ) =>
      Effect.gen(function* () {
        const model = resolveModel(node, lastImplementerInstanceId, payload.defaultUltracode);
        const mergedResults = extraInputs ? { ...results, ...extraInputs } : results;
        const brief = buildBrief({
          goal: payload.goal,
          node: { ...node, ultracode: node.ultracode ?? payload.defaultUltracode },
          skillsMap,
          results: mergedResults,
        });

        const agentOpts: Record<string, unknown> = {
          project: payload.project,
          title: `${payload.title} · ${node.id}`,
          brief,
          model,
          workspace: buildWorkspace(node),
          returns: NodeOutput,
          timeout: node.timeout ?? "45 minutes",
        };
        if (node.runtimeMode) agentOpts.runtimeMode = node.runtimeMode;
        if (node.interactionMode) agentOpts.interactionMode = node.interactionMode;

        const out = yield* agent(stepName, agentOpts);
        return { id: node.id, action: node.action, instanceId: model.instanceId, value: out.value };
      });

    const runAgentsStage = (
      prefix: string,
      stage: {
        id: string;
        mode?: "serial" | "parallel";
        concurrency?: number;
        nodes: ReadonlyArray<{
          id: string;
          action: string;
          lenses?: ReadonlyArray<string>;
          task: string;
          inputsFrom?: ReadonlyArray<string>;
          preset?: string;
          model?: ResolvedModel;
          ultracode?: boolean;
          workspace?: "root" | "worktree";
          baseRef?: string;
          startFromOrigin?: boolean;
          runtimeMode?: "full-access" | "auto" | "auto-accept-edits" | "approval-required";
          interactionMode?: "default" | "plan";
          timeout?: string;
        }>;
      },
    ) =>
      Effect.gen(function* () {
        if (stage.mode === "parallel" && stage.nodes.length > 1) {
          const concurrency = stage.concurrency ?? stage.nodes.length;
          const outputs = yield* Effect.all(
            stage.nodes.map((node) => runNode(`${prefix}/${node.id}`, node)),
            { concurrency },
          );
          const blocked: Array<string> = [];
          for (const out of outputs) {
            results[out.id] = out.value;
            if (out.action === "implement" || out.action === "debug") {
              lastImplementerInstanceId = out.instanceId;
            }
            if (out.value.status === "blocked") {
              blocked.push(`${out.id}: ${out.value.summary}`);
            }
          }
          if (blocked.length > 0) {
            return yield* stop(`Blocked in ${stage.id}: ${blocked.join(" | ")}`);
          }
          return;
        }

        for (const node of stage.nodes) {
          const out = yield* runNode(`${prefix}/${node.id}`, node);
          results[out.id] = out.value;
          if (out.action === "implement" || out.action === "debug") {
            lastImplementerInstanceId = out.instanceId;
          }
          if (out.value.status === "blocked") {
            return yield* stop(`Blocked at ${node.id}: ${out.value.summary}`);
          }
        }
      });

    for (let si = 0; si < payload.stages.length; si++) {
      const stage = payload.stages[si];
      const prefix = `s${si}`;

      if (stage.kind === "agents") {
        const nodes = stage.nodes ?? [];
        if (nodes.length === 0) continue;
        yield* runAgentsStage(prefix, {
          id: stage.id,
          mode: stage.mode,
          concurrency: stage.concurrency,
          nodes,
        });
        continue;
      }

      if (stage.kind === "ask") {
        const data = Object.fromEntries(selectInputs(results, stage.inputsFrom));
        const choices = stage.choices && stage.choices.length > 0 ? [...stage.choices] : ["continue", "stop"];
        const answer = yield* ask(`${prefix}/ask-${stage.id}`, {
          kind: "gate",
          title: stage.title ?? `Approve stage ${stage.id}?`,
          choices,
          data,
          timeout: stage.timeout ?? "2 days",
        });
        if (Option.isNone(answer) || answer.value.choice === "stop") {
          return yield* stop(`Stopped at gate ${stage.id}`);
        }
        results[stage.id] = {
          status: "done",
          summary: answer.value.reason
            ? `User choice: ${answer.value.choice}. Note: ${answer.value.reason}`
            : `User choice: ${answer.value.choice}`,
        };
        continue;
      }

      if (stage.kind === "expand") {
        if (!stage.planner) {
          return yield* stop(`Stage ${stage.id} (expand) is missing planner`);
        }
        const planner = stage.planner;
        const model = resolveModel(planner, lastImplementerInstanceId, payload.defaultUltracode);
        const brief = buildBrief({
          goal: payload.goal,
          node: { ...planner, ultracode: planner.ultracode ?? payload.defaultUltracode },
          skillsMap,
          results,
          extraInstruction: [
            "Return structured JSON matching ExpandOutput:",
            '- status: "done" | "blocked"',
            "- summary: synthesis of decisions, trade-offs, and chosen direction",
            '- nextStages: ordered array of stages to execute next. Each stage has { id, mode: "serial" | "parallel", concurrency?, nodes: [{ id, action, lenses?, task, inputsFrom?, preset?, ultracode?, workspace?: "root" | "worktree", timeout? }] }.',
            'Use workspace: "worktree" for parallel code-editing nodes. Leave ultracode omitted/false unless specifically requested. Keep node ids unique.',
          ].join("\n"),
        });

        const plannerOpts: Record<string, unknown> = {
          project: payload.project,
          title: `${payload.title} · ${planner.id}`,
          brief,
          model,
          workspace: buildWorkspace(planner),
          returns: ExpandOutput,
          timeout: planner.timeout ?? "45 minutes",
        };
        if (planner.runtimeMode) plannerOpts.runtimeMode = planner.runtimeMode;
        if (planner.interactionMode) plannerOpts.interactionMode = planner.interactionMode;

        const planned = yield* agent(`${prefix}/expand-plan-${stage.id}`, plannerOpts);

        results[planner.id] = {
          status: planned.value.status,
          summary: planned.value.summary,
        };
        if (planned.value.status === "blocked") {
          return yield* stop(`Blocked at expand ${stage.id}: ${planned.value.summary}`);
        }

        let nextStages = planned.value.nextStages;
        if (stage.confirm !== false && nextStages.length > 0) {
          const preview = nextStages.map((es) => ({
            id: es.id,
            mode: es.mode ?? "serial",
            nodes: es.nodes.map((n) => ({
              id: n.id,
              action: n.action,
              lenses: n.lenses ?? [],
              preset: n.preset ?? "default",
              ultracode: n.ultracode ?? payload.defaultUltracode ?? false,
              workspace: n.workspace ?? "root",
            })),
          }));
          const answer = yield* ask(`${prefix}/expand-ask-${stage.id}`, {
            kind: "expand",
            title: stage.askTitle ?? `Approve ${nextStages.length} planned stage(s) for ${stage.id}?`,
            choices: ["approve", "approve-ultracode", "stop"],
            data: { summary: planned.value.summary, nextStages: preview },
            timeout: stage.timeout ?? "2 days",
          });
          if (
            Option.isNone(answer) ||
            (answer.value.choice !== "approve" && answer.value.choice !== "approve-ultracode")
          ) {
            return yield* stop(`Expanded plan rejected at ${stage.id}`);
          }
          if (answer.value.choice === "approve-ultracode") {
            nextStages = nextStages.map((es) => ({
              ...es,
              nodes: es.nodes.map((n) => ({ ...n, ultracode: true })),
            }));
          }
          if (answer.value.reason) {
            results[planner.id] = {
              status: planned.value.status,
              summary: `${planned.value.summary}\n\nUser approval note: ${answer.value.reason}`,
            };
          }
        }

        for (let ei = 0; ei < nextStages.length; ei++) {
          yield* runAgentsStage(`${prefix}/e${ei}`, nextStages[ei]);
        }
        continue;
      }

      if (stage.kind === "loop") {
        const checks = stage.checks ?? [];
        const fix = stage.fix;
        const maxRounds = stage.maxRounds ?? 2;
        if (checks.length === 0) continue;

        let passed = false;
        for (let round = 1; round <= maxRounds; round++) {
          const roundFindings: Record<string, StoredResult> = {};
          const checkOutputs = yield* Effect.all(
            checks.map((c) => runNode(`${prefix}/r${round}/check-${c.id}`, c)),
            { concurrency: checks.length },
          );
          let needsFix = false;
          for (const out of checkOutputs) {
            results[out.id] = out.value;
            roundFindings[out.id] = out.value;
            if (out.value.status !== "done") needsFix = true;
          }

          if (!needsFix) {
            passed = true;
            break;
          }

          if (!fix || round === maxRounds) break;

          const fixNode = {
            ...fix,
            inputsFrom: [...new Set([...(fix.inputsFrom ?? []), ...Object.keys(roundFindings)])],
          };
          const fixed = yield* runNode(`${prefix}/r${round}/fix-${fix.id}`, fixNode, roundFindings);
          results[fix.id] = fixed.value;
          if (fixed.action === "implement" || fixed.action === "debug") {
            lastImplementerInstanceId = fixed.instanceId;
          }
          if (fixed.value.status === "blocked") {
            return yield* stop(`Loop fix blocked at ${stage.id} round ${round}: ${fixed.value.summary}`);
          }
        }

        if (!passed) {
          const answer = yield* ask(`${prefix}/loop-ask-${stage.id}`, {
            kind: "loop",
            title: `Checks in ${stage.id} still failing after ${maxRounds} round(s). Continue anyway?`,
            choices: ["continue", "stop"],
            data: Object.fromEntries(checks.map((c) => [c.id, results[c.id]])),
            timeout: stage.timeout ?? "2 days",
          });
          if (Option.isNone(answer) || answer.value.choice !== "continue") {
            return yield* stop(`Loop ${stage.id} did not pass after ${maxRounds} round(s)`);
          }
        }
      }
    }

    return { goal: payload.goal, results };
  }),
);
