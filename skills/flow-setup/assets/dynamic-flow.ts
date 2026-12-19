import { spawn } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const { workflow, step, agent, ask, stop, title, tags, subject } = T3;

// T3 Code enforces a 120,000-character limit per thread message.
// Keep inline summaries compact, spill oversized outputs to a durable run dir
// (outside /tmp), and hard-cap every agent brief well below the limit.
const INLINE_SUMMARY_CAP = 4_000;
const SPILL_EXCERPT_CHARS = 2_400;
const MAX_BRIEF_CHARS = 90_000;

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

const NotifyMode = Schema.Literals(["gates", "stages", "off"]);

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
  artifactsDir: Schema.optional(Schema.String),
  defaultUltracode: Schema.optional(Schema.Boolean),
  notifyThreadId: Schema.optional(Schema.String),
  notifyMode: Schema.optional(NotifyMode),
  desktopNotify: Schema.optional(Schema.Boolean),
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

function sanitizeSegment(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/^-+|-+$/g, "") || "item";
}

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

function resolveRunDirPath(runId: string, preferredDir?: string): string {
  return preferredDir || join(homedir(), ".t3", "flow-runs", sanitizeSegment(runId));
}

function ensureRunDir(runId: string, preferredDir?: string): string {
  const dir = resolveRunDirPath(runId, preferredDir);
  mkdirSync(dir, { recursive: true });
  return dir;
}

function findT3Bin(): string {
  const candidates = [
    process.env.T3_BIN,
    join(homedir(), ".local", "bin", "t3"),
    "/opt/homebrew/bin/t3",
    "/usr/local/bin/t3",
  ].filter((p): p is string => Boolean(p));
  for (const bin of candidates) {
    if (existsSync(bin)) return bin;
  }
  return "t3";
}

function escapeAppleScript(text: string): string {
  return text.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\s+/g, " ").trim();
}

function cleanChildEnv(): Record<string, string> {
  const home = homedir();
  const basePath = process.env.PATH ?? "/usr/bin:/bin:/usr/sbin:/sbin";
  const localBin = join(home, ".local", "bin");
  const fullPath = basePath.includes(localBin) ? basePath : `${localBin}:${basePath}`;
  const env: Record<string, string> = {
    HOME: home,
    PATH: fullPath,
  };
  if (process.env.USER) env.USER = process.env.USER;
  if (process.env.LOGNAME) env.LOGNAME = process.env.LOGNAME;
  if (process.env.TMPDIR) env.TMPDIR = process.env.TMPDIR;
  if (process.env.LANG) env.LANG = process.env.LANG;
  return env;
}

function runChildAsync(
  cmd: string,
  args: ReadonlyArray<string>,
  timeoutMs: number,
): Promise<{ ok: boolean; code: number | null; stderr: string }> {
  return new Promise((resolve) => {
    let settled = false;
    let output = "";
    const finish = (ok: boolean, code: number | null, errText: string) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ ok, code, stderr: errText.trim() });
    };
    let child;
    try {
      child = spawn(cmd, [...args], {
        stdio: ["ignore", "pipe", "pipe"],
        env: cleanChildEnv(),
      });
    } catch (err) {
      finish(false, null, err instanceof Error ? err.message : String(err));
      return;
    }
    const timer = setTimeout(() => {
      try {
        child.kill("SIGTERM");
      } catch {
        // ignore
      }
      finish(false, null, `timed out after ${timeoutMs}ms${output ? ` (${output.trim()})` : ""}`);
    }, timeoutMs);
    const appendOut = (chunk: Buffer | string) => {
      if (output.length < 1_000) output += String(chunk);
    };
    child.stdout?.on("data", appendOut);
    child.stderr?.on("data", appendOut);
    child.on("error", (err: Error) => finish(false, null, err.message));
    child.on("close", (code: number | null) => finish(code === 0, code, output));
  });
}

async function sendDesktopNotification(heading: string, body: string): Promise<void> {
  if (process.platform !== "darwin") return;
  const safeTitle = escapeAppleScript(heading.slice(0, 80));
  const safeBody = escapeAppleScript(body.slice(0, 200));
  await runChildAsync(
    "osascript",
    ["-e", `display notification "${safeBody}" with title "${safeTitle}"`],
    5_000,
  );
}

async function sendThreadMessage(
  threadId: string,
  message: string,
  runDir?: string,
): Promise<void> {
  // Must stay async (non-blocking): `t3 thread send` calls back into this same T3 server's
  // event loop over HTTP, so spawnSync would deadlock until timeout.
  const res = await runChildAsync(findT3Bin(), ["thread", "send", threadId, message], 15_000);
  if (!res.ok && runDir) {
    appendStatusLine(
      runDir,
      `WARN thread-notify failed (code=${res.code ?? "null"}): ${res.stderr || "unknown error"}`,
    );
  }
}

function formatThreadRef(thread: unknown): string | null {
  if (!thread) return null;
  if (typeof thread === "string") return thread;
  if (typeof thread === "object") {
    const rec = thread as Record<string, unknown>;
    const id =
      typeof rec.threadId === "string"
        ? rec.threadId
        : typeof rec.id === "string"
          ? rec.id
          : null;
    if (id) {
      return typeof rec.environmentId === "string" && rec.environmentId
        ? `${id} (env: ${rec.environmentId})`
        : id;
    }
    try {
      return JSON.stringify(thread);
    } catch {
      return null;
    }
  }
  return String(thread);
}

function appendStatusLine(runDir: string, line: string): void {
  try {
    mkdirSync(runDir, { recursive: true });
    appendFileSync(join(runDir, "status.md"), `- ${line}\n`, "utf8");
  } catch {
    // Best-effort status log.
  }
}

type StoredResult = {
  status: string;
  summary: string;
  artifacts?: ReadonlyArray<string>;
};

function spillSummaryToDisk(
  runDir: string,
  stepName: string,
  value: {
    status: "done" | "needs_changes" | "blocked";
    summary: string;
    artifacts?: ReadonlyArray<string>;
  },
): {
  status: "done" | "needs_changes" | "blocked";
  summary: string;
  artifacts: Array<string>;
} {
  mkdirSync(runDir, { recursive: true });
  const filePath = join(runDir, `${sanitizeSegment(stepName)}.md`);
  writeFileSync(filePath, value.summary, "utf8");

  const existing = value.artifacts ? [...value.artifacts] : [];
  if (!existing.includes(filePath)) existing.push(filePath);

  const excerpt = value.summary.slice(0, SPILL_EXCERPT_CHARS).trimEnd();
  const compacted = [
    excerpt,
    "",
    `[Truncated inline summary: full ${value.summary.length}-char output saved to ${filePath}. Read that file directly when full details are needed.]`,
  ].join("\n");

  return {
    status: value.status,
    summary: compacted,
    artifacts: existing,
  };
}

function writeExpandedPlanDoc(
  runDir: string,
  stageId: string,
  summary: string,
  artifacts: ReadonlyArray<string> | undefined,
  nextStages: ReadonlyArray<{
    id: string;
    mode?: "serial" | "parallel";
    concurrency?: number;
    nodes: ReadonlyArray<NodeInput>;
  }>,
  defaultUltracode?: boolean,
): string {
  mkdirSync(runDir, { recursive: true });
  const filePath = join(runDir, `plan-${sanitizeSegment(stageId)}.md`);
  const lines: Array<string> = [
    `# Expanded Plan: ${stageId}`,
    "",
    "## Synthesis Summary",
    summary,
  ];
  if (artifacts && artifacts.length > 0) {
    lines.push("", "## Referenced Artifacts", ...artifacts.map((a) => `- ${a}`));
  }
  lines.push("", "## Planned Stages");
  for (let i = 0; i < nextStages.length; i++) {
    const st = nextStages[i];
    const mode = st.mode ?? "serial";
    lines.push("", `### Stage ${i + 1}: \`${st.id}\` (${mode})`);
    for (const n of st.nodes) {
      const lenses = n.lenses?.length ? ` +${n.lenses.join(", +")}` : "";
      const preset = n.preset ?? (n.model ? `${n.model.instanceId}/${n.model.model}` : "default");
      const ultra = n.ultracode ?? defaultUltracode ?? false;
      const ws = n.workspace ?? "root";
      const timeout = n.timeout ?? "45 minutes";
      const rt = n.runtimeMode ?? "default";
      lines.push(
        `- **\`${n.id}\`** (\`${n.action}\`${lenses}) | model: \`${preset}\` | ultracode: \`${ultra}\` | workspace: \`${ws}\` | runtimeMode: \`${rt}\` | timeout: \`${timeout}\``,
      );
      lines.push(`  - Task: ${n.task.replace(/\s+/g, " ").trim()}`);
    }
  }
  writeFileSync(filePath, lines.join("\n") + "\n", "utf8");
  return filePath;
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

function formatPriorOutputs(
  prior: Array<[string, StoredResult]>,
  maxChars: number,
): string {
  if (prior.length === 0) return "";
  const formatEntry = ([id, res]: [string, StoredResult], summaryLimit?: number): string => {
    const files = res.artifacts?.length
      ? `\nArtifacts (read directly for full details): ${res.artifacts.join(", ")}`
      : "";
    let body = res.summary;
    if (summaryLimit !== undefined && body.length > summaryLimit) {
      const cut = Math.max(200, summaryLimit - 120);
      body = `${body.slice(0, cut).trimEnd()}\n[Trimmed to fit brief budget; inspect listed artifact files for full text.]`;
    }
    return `## ${id} [${res.status}]\n${body}${files}`;
  };

  const full = prior.map((entry) => formatEntry(entry)).join("\n\n");
  if (full.length <= maxChars) return `# Prior Outputs\n${full}`;

  const perItemBudget = Math.max(400, Math.floor((maxChars - 200) / prior.length));
  const compacted = prior.map((entry) => formatEntry(entry, perItemBudget)).join("\n\n");
  return `# Prior Outputs\n${compacted}`;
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
  runDir: string;
  extraInstruction?: string;
}): string {
  const { goal, node, skillsMap, results, runDir, extraInstruction } = opts;
  const skillNames = [node.action, ...(node.lenses ?? [])];
  const skillBlocks = skillNames.map((name) => {
    const body = skillsMap[name];
    return body ? `### Skill: ${name}\n${body}` : `### Skill: ${name}\nFollow the \`/${name}\` skill.`;
  });

  const boundaryLines = [
    "- You are a single atomic node inside a T3 `dynamic-flow` run. Stay focused on this node's scoped task.",
    "- Synchronous, non-conflicting subagents that finish within your turn (e.g., read-only research helpers, or disjoint edits inside your own isolated worktree) are fine.",
    "- Do not invoke `/flow`, start another workflow, launch cross-turn async `delegate_task` waits, or spawn editing subagents that could contend on a shared workspace.",
    `- Durable run artifacts directory: \`${runDir}\` (persistent across restarts; never use \`/tmp\` for handoff files).`,
  ];
  if (node.ultracode) {
    boundaryLines.push(
      "- Ultracode was explicitly enabled for this node; stay within your assigned workspace and scope.",
    );
  }

  const outputContract = extraInstruction
    ? `# Output Contract\n${extraInstruction}`
    : [
        "# Output Contract",
        "Return structured JSON with:",
        '- status: "done" | "needs_changes" | "blocked"',
        `- summary: concise, evidence-backed executive summary (keep <= ${INLINE_SUMMARY_CAP} characters)`,
        "- artifacts: optional list of key file paths, branch names, or URLs",
        `- For detailed proposals, research reports, or long analyses, write the full document to \`${join(runDir, `${sanitizeSegment(node.id)}.md`)}\` (or a repo path requested by the task), list that path in \`artifacts\`, and keep \`summary\` short.`,
      ].join("\n");

  const coreBeforePrior = [
    `# Goal\n${goal}`,
    `# Node (${node.id} · ${skillNames.join(" + ")})\n${node.task}`,
    `# Execution Boundary\n${boundaryLines.join("\n")}`,
    `# Atomic Skills\n${skillBlocks.join("\n\n")}`,
  ];

  const baseSize =
    coreBeforePrior.reduce((n, s) => n + s.length + 2, 0) + outputContract.length + 2;
  const priorBudget = Math.max(2_000, MAX_BRIEF_CHARS - baseSize);
  const prior = selectInputs(results, node.inputsFrom);
  const priorSection = formatPriorOutputs(prior, priorBudget);

  const sections = priorSection
    ? [...coreBeforePrior, priorSection, outputContract]
    : [...coreBeforePrior, outputContract];

  const joined = sections.join("\n\n");
  if (joined.length <= MAX_BRIEF_CHARS) return joined;

  const suffix =
    "\n\n[Brief truncated to stay within T3 message size limit. Inspect artifact files directly.]";
  return `${joined.slice(0, MAX_BRIEF_CHARS - suffix.length)}${suffix}`;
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

type NodeInput = {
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
};

type PayloadInput = {
  title: string;
  project: string;
  goal: string;
  tags?: ReadonlyArray<string>;
  skillsDir?: string;
  artifactsDir?: string;
  defaultUltracode?: boolean;
  notifyThreadId?: string;
  notifyMode?: "gates" | "stages" | "off";
  desktopNotify?: boolean;
  stages: ReadonlyArray<{
    id: string;
    kind: "agents" | "ask" | "expand" | "loop";
    mode?: "serial" | "parallel";
    concurrency?: number;
    nodes?: ReadonlyArray<NodeInput>;
    title?: string;
    choices?: ReadonlyArray<string>;
    inputsFrom?: ReadonlyArray<string>;
    timeout?: string;
    planner?: NodeInput;
    confirm?: boolean;
    askTitle?: string;
    maxRounds?: number;
    checks?: ReadonlyArray<NodeInput>;
    fix?: NodeInput;
  }>;
};

export default workflow(
  "dynamic-flow",
  {
    version: 2,
    payload: FlowPayload,
    asks: {
      gate: "Workflow gate",
      expand: "Approve dynamic stages",
      loop: "Loop resolution",
      failure: "Failed node recovery",
    },
    onEnd: (payload: PayloadInput, end: { id: string; outcome: string; reason?: string }) =>
      Effect.gen(function* () {
        const notifyMode = payload.notifyMode ?? "gates";
        const desktopNotify = payload.desktopNotify !== false;
        const runDir = resolveRunDirPath(end.id, payload.artifactsDir);
        const statusFile = join(runDir, "status.md");
        const detail = end.reason ? `${end.outcome}: ${end.reason}` : end.outcome;

        appendStatusLine(runDir, `END (${detail})`);
        if (desktopNotify) {
          yield* Effect.promise(() =>
            sendDesktopNotification(`T3 Flow ${end.outcome} · ${payload.title}`, detail),
          );
        }
        if (payload.notifyThreadId && notifyMode !== "off") {
          const endMsg = [
            "[dynamic-flow event: run-ended]",
            `Run: ${end.id} (${payload.title})`,
            `Outcome: ${detail}`,
            `Artifacts dir: ${runDir}`,
            existsSync(statusFile) ? `Status log: ${statusFile}` : "",
            "",
            "Summarize the final workflow outcome and key artifacts concisely for the user (inspect status log or `t3 workflow show` if needed).",
          ]
            .filter(Boolean)
            .join("\n");
          yield* Effect.promise(() => sendThreadMessage(payload.notifyThreadId!, endMsg, runDir));
        }
      }),
  },
  Effect.fn(function* (payload: PayloadInput, run: { id: string }) {
    yield* title(payload.title);
    if (payload.tags && payload.tags.length > 0) {
      yield* tags([...payload.tags]);
    }
    if (payload.notifyThreadId) {
      yield* subject({ threadId: payload.notifyThreadId });
    }

    const notifyMode = payload.notifyMode ?? "gates";
    const desktopNotify = payload.desktopNotify !== false;

    const skillsMap = yield* step(
      "load-skills",
      { returns: Schema.Record(Schema.String, Schema.String) },
      Effect.gen(function* () {
        return readSkillsMap(payload.skillsDir);
      }),
    );

    const runDir = yield* step(
      "init-run-dir",
      { returns: Schema.String },
      Effect.gen(function* () {
        return ensureRunDir(run.id, payload.artifactsDir);
      }),
    );

    const notifyEvent = (
      stepName: string,
      opts: {
        level: "stage" | "gate";
        desktopTitle: string;
        desktopBody: string;
        statusLine: string;
        threadMessage?: string;
      },
    ) =>
      Effect.gen(function* () {
        const shouldSendThread =
          Boolean(payload.notifyThreadId && opts.threadMessage) &&
          notifyMode !== "off" &&
          (opts.level === "gate" || notifyMode === "stages");

        yield* step.try(
          stepName,
          { returns: Schema.Void },
          Effect.gen(function* () {
            appendStatusLine(runDir, opts.statusLine);
            if (desktopNotify) {
              yield* Effect.promise(() =>
                sendDesktopNotification(opts.desktopTitle, opts.desktopBody),
              );
            }
            if (shouldSendThread && payload.notifyThreadId && opts.threadMessage) {
              const tid = payload.notifyThreadId;
              const msg = opts.threadMessage;
              yield* Effect.promise(() => sendThreadMessage(tid, msg, runDir));
            }
          }),
        );
      });

    const results: Record<string, StoredResult> = {};
    let lastImplementerInstanceId: string | undefined = undefined;

    const maybeSpillNodeOutput = (
      stepName: string,
      value: {
        status: "done" | "needs_changes" | "blocked";
        summary: string;
        artifacts?: ReadonlyArray<string>;
      },
    ) =>
      Effect.gen(function* () {
        if (value.summary.length <= INLINE_SUMMARY_CAP) return value;
        return yield* step(
          `${stepName}/spill`,
          { returns: NodeOutput },
          Effect.gen(function* () {
            return spillSummaryToDisk(runDir, stepName, value);
          }),
        );
      });

    const runAgentWithRecovery = <T>(opts: {
      baseStepName: string;
      node: NodeInput;
      returnsSchema: unknown;
      mergedResults: Record<string, StoredResult>;
      extraInstruction?: string;
      model: ResolvedModel;
    }) =>
      Effect.gen(function* () {
        let attempt = 1;
        let retryGuidance: string | undefined = undefined;

        while (true) {
          const stepName = attempt === 1 ? opts.baseStepName : `${opts.baseStepName}#${attempt}`;
          const taskText = retryGuidance
            ? `${opts.node.task}\n\nRetry guidance (attempt #${attempt}): ${retryGuidance}`
            : opts.node.task;
          const brief = buildBrief({
            goal: payload.goal,
            node: {
              ...opts.node,
              task: taskText,
              ultracode: opts.node.ultracode ?? payload.defaultUltracode,
            },
            skillsMap,
            results: opts.mergedResults,
            runDir,
            extraInstruction: opts.extraInstruction,
          });

          const agentOpts: Record<string, unknown> = {
            project: payload.project,
            title:
              attempt === 1
                ? `${payload.title} · ${opts.node.id}`
                : `${payload.title} · ${opts.node.id} (#${attempt})`,
            brief,
            model: opts.model,
            workspace: buildWorkspace(opts.node),
            returns: opts.returnsSchema,
            timeout: opts.node.timeout ?? "45 minutes",
          };
          if (opts.node.runtimeMode) agentOpts.runtimeMode = opts.node.runtimeMode;
          if (opts.node.interactionMode) agentOpts.interactionMode = opts.node.interactionMode;

          const attemptOut = yield* agent.try(stepName, agentOpts);
          if (attemptOut.outcome === "done") {
            return { stepName, skipped: false, value: attemptOut.value as T };
          }

          const failWait = `${stepName}/fail-ask`;
          const childThreadRef = formatThreadRef(attemptOut.thread);
          yield* notifyEvent(`${stepName}/fail-notify`, {
            level: "gate",
            desktopTitle: `T3 Flow Failed · ${payload.title}`,
            desktopBody: `Node ${opts.node.id} failed (attempt #${attempt}): ${attemptOut.reason}`,
            statusLine: `FAILED \`${opts.node.id}\` (attempt #${attempt}): ${attemptOut.reason}`,
            threadMessage: [
              "[dynamic-flow event: node-failed]",
              `Run: ${run.id} (${payload.title})`,
              `Node: ${opts.node.id} (${opts.node.action}, attempt #${attempt})`,
              `Reason: ${attemptOut.reason}`,
              childThreadRef ? `Child thread: ${childThreadRef}` : "",
              `Artifacts dir: ${runDir}`,
              "",
              "Report this failure concisely to the user and ask them to pick: `retry`, `skip`, or `stop` (with optional guidance).",
              `Once they reply, submit via: t3 workflow signal '{"choice":"<choice>","reason":"<optional guidance>"}' --run ${run.id} --wait ${failWait}`,
            ]
              .filter(Boolean)
              .join("\n"),
          });

          const decision = yield* ask(failWait, {
            kind: "failure",
            title: `Node "${opts.node.id}" failed (attempt #${attempt}). Retry, skip, or stop?`,
            choices: ["retry", "skip", "stop"],
            data: {
              nodeId: opts.node.id,
              attempt,
              reason: attemptOut.reason,
              childThread: childThreadRef,
            },
            timeout: "2 days",
          });

          if (Option.isNone(decision) || decision.value.choice === "stop") {
            return yield* stop(`Node ${opts.node.id} failed and stopped: ${attemptOut.reason}`);
          }
          if (decision.value.choice === "skip") {
            return {
              stepName,
              skipped: true,
              skipReason: decision.value.reason,
              failReason: attemptOut.reason,
              value: undefined as T,
            };
          }
          retryGuidance = decision.value.reason;
          attempt += 1;
        }
      });

    const runNode = (
      stepName: string,
      node: NodeInput,
      extraInputs?: Record<string, StoredResult>,
    ) =>
      Effect.gen(function* () {
        const model = resolveModel(node, lastImplementerInstanceId, payload.defaultUltracode);
        const mergedResults = extraInputs ? { ...results, ...extraInputs } : results;
        const ran = yield* runAgentWithRecovery<{
          status: "done" | "needs_changes" | "blocked";
          summary: string;
          artifacts?: ReadonlyArray<string>;
        }>({
          baseStepName: stepName,
          node,
          returnsSchema: NodeOutput,
          mergedResults,
          model,
        });

        if (ran.skipped) {
          return {
            id: node.id,
            action: node.action,
            instanceId: model.instanceId,
            value: {
              status: "done" as const,
              summary: ran.skipReason
                ? `Skipped by user after failure (${ran.failReason}). Note: ${ran.skipReason}`
                : `Skipped by user after failure (${ran.failReason}).`,
            },
          };
        }

        const value = yield* maybeSpillNodeOutput(ran.stepName, ran.value);
        return { id: node.id, action: node.action, instanceId: model.instanceId, value };
      });

    const runAgentsStage = (
      prefix: string,
      stage: {
        id: string;
        mode?: "serial" | "parallel";
        concurrency?: number;
        nodes: ReadonlyArray<NodeInput>;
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
          yield* notifyEvent(`${prefix}/stage-notify`, {
            level: "stage",
            desktopTitle: `T3 Flow · ${payload.title}`,
            desktopBody: `Stage "${stage.id}" completed (${outputs.map((o) => o.id).join(", ")}).`,
            statusLine: `DONE stage \`${stage.id}\` (${outputs.map((o) => `${o.id}:${o.value.status}`).join(", ")})`,
            threadMessage: [
              "[dynamic-flow event: stage-done]",
              `Run: ${run.id} (${payload.title})`,
              `Stage: ${stage.id} (${outputs.map((o) => `${o.id}=${o.value.status}`).join(", ")})`,
              `Status log: ${join(runDir, "status.md")}`,
              "",
              "Relay a concise 2-4 line progress update to the user. Do not run tools or start extra work.",
            ].join("\n"),
          });
          return;
        }

        const completedIds: Array<string> = [];
        for (const node of stage.nodes) {
          const out = yield* runNode(`${prefix}/${node.id}`, node);
          results[out.id] = out.value;
          completedIds.push(`${out.id}:${out.value.status}`);
          if (out.action === "implement" || out.action === "debug") {
            lastImplementerInstanceId = out.instanceId;
          }
          if (out.value.status === "blocked") {
            return yield* stop(`Blocked at ${node.id}: ${out.value.summary}`);
          }
        }
        yield* notifyEvent(`${prefix}/stage-notify`, {
          level: "stage",
          desktopTitle: `T3 Flow · ${payload.title}`,
          desktopBody: `Stage "${stage.id}" completed (${stage.nodes.map((n) => n.id).join(", ")}).`,
          statusLine: `DONE stage \`${stage.id}\` (${completedIds.join(", ")})`,
          threadMessage: [
            "[dynamic-flow event: stage-done]",
            `Run: ${run.id} (${payload.title})`,
            `Stage: ${stage.id} (${completedIds.join(", ")})`,
            `Status log: ${join(runDir, "status.md")}`,
            "",
            "Relay a concise 2-4 line progress update to the user. Do not run tools or start extra work.",
          ].join("\n"),
        });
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
        const prior = selectInputs(results, stage.inputsFrom);
        const data = Object.fromEntries(prior);
        const choices =
          stage.choices && stage.choices.length > 0 ? [...stage.choices] : ["continue", "stop"];
        const waitName = `${prefix}/ask-${stage.id}`;
        const askTitle = stage.title ?? `Approve stage ${stage.id}?`;
        const artifactPaths = prior.flatMap(([, r]) => r.artifacts ?? []);

        yield* notifyEvent(`${prefix}/ask-notify-${stage.id}`, {
          level: "gate",
          desktopTitle: `T3 Flow Needs You · ${payload.title}`,
          desktopBody: `${askTitle} (${choices.join(" / ")})`,
          statusLine: `WAITING gate \`${stage.id}\`: ${askTitle}`,
          threadMessage: [
            "[dynamic-flow event: gate]",
            `Run: ${run.id} (${payload.title})`,
            `Gate: ${stage.id} — ${askTitle}`,
            `Choices: ${choices.join(", ")}`,
            artifactPaths.length > 0 ? `Artifacts: ${artifactPaths.join(", ")}` : "",
            `Run dir: ${runDir}`,
            "",
            "Summarize the relevant prior outputs/artifacts concisely and ask the user to choose one of the choices above (with optional note).",
            `When they reply, submit via: t3 workflow signal '{"choice":"<choice>","reason":"<optional note>"}' --run ${run.id} --wait ${waitName}`,
          ]
            .filter(Boolean)
            .join("\n"),
        });

        const answer = yield* ask(waitName, {
          kind: "gate",
          title: askTitle,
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
        const expandExtra = [
          "Return structured JSON matching ExpandOutput:",
          '- status: "done" | "blocked"',
          `- summary: concise synthesis of decisions, trade-offs, and chosen direction (keep <= ${INLINE_SUMMARY_CAP} characters)`,
          `- If your synthesis is long, write the full plan to \`${join(runDir, `${sanitizeSegment(planner.id)}.md`)}\` and reference that path in \`summary\` and downstream node tasks.`,
          '- nextStages: ordered array of stages to execute next. Each stage has { id, mode: "serial" | "parallel", concurrency?, nodes: [{ id, action, lenses?, task, inputsFrom?, preset?, ultracode?, workspace?: "root" | "worktree", timeout? }] }.',
          'Use workspace: "worktree" for parallel code-editing nodes. Leave ultracode omitted/false unless specifically requested. Keep node ids unique.',
        ].join("\n");

        const planStepName = `${prefix}/expand-plan-${stage.id}`;
        const plannedRun = yield* runAgentWithRecovery<{
          status: "done" | "blocked";
          summary: string;
          nextStages: ReadonlyArray<{
            id: string;
            mode?: "serial" | "parallel";
            concurrency?: number;
            nodes: ReadonlyArray<NodeInput>;
          }>;
        }>({
          baseStepName: planStepName,
          node: planner,
          returnsSchema: ExpandOutput,
          mergedResults: results,
          extraInstruction: expandExtra,
          model,
        });

        if (plannedRun.skipped) {
          results[planner.id] = {
            status: "done",
            summary: `Expand stage ${stage.id} skipped by user.`,
          };
          continue;
        }

        const plannedValue = plannedRun.value;
        const storedPlan = yield* maybeSpillNodeOutput(plannedRun.stepName, {
          status: plannedValue.status,
          summary: plannedValue.summary,
        });

        results[planner.id] = storedPlan;
        if (plannedValue.status === "blocked") {
          return yield* stop(`Blocked at expand ${stage.id}: ${storedPlan.summary}`);
        }

        let nextStages = plannedValue.nextStages;
        if (stage.confirm !== false && nextStages.length > 0) {
          const planDocPath = yield* step(
            `${prefix}/expand-write-plan-${stage.id}`,
            { returns: Schema.String },
            Effect.gen(function* () {
              return writeExpandedPlanDoc(
                runDir,
                stage.id,
                storedPlan.summary,
                storedPlan.artifacts,
                nextStages,
                payload.defaultUltracode,
              );
            }),
          );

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
              runtimeMode: n.runtimeMode ?? "default",
              timeout: n.timeout ?? "45 minutes",
            })),
          }));

          const waitName = `${prefix}/expand-ask-${stage.id}`;
          const askTitle =
            stage.askTitle ?? `Approve ${nextStages.length} planned stage(s) for ${stage.id}?`;

          yield* notifyEvent(`${prefix}/expand-notify-${stage.id}`, {
            level: "gate",
            desktopTitle: `T3 Flow Approval · ${payload.title}`,
            desktopBody: `${askTitle} (approve / approve-ultracode / stop)`,
            statusLine: `WAITING expand approval \`${stage.id}\` (${nextStages.length} stage(s))`,
            threadMessage: [
              "[dynamic-flow event: expand-approval]",
              `Run: ${run.id} (${payload.title})`,
              `Stage: ${stage.id} — ${askTitle}`,
              `Full plan file (read this to avoid truncation): ${planDocPath}`,
              storedPlan.artifacts?.length ? `Artifacts: ${storedPlan.artifacts.join(", ")}` : "",
              "Choices: approve, approve-ultracode, stop",
              "",
              "Read the full plan file above, present the key synthesis and ALL planned stages/nodes clearly to the user, and ask them to pick: `approve`, `approve-ultracode`, or `stop` (with optional note).",
              `When they reply, submit via: t3 workflow signal '{"choice":"<choice>","reason":"<optional note>"}' --run ${run.id} --wait ${waitName}`,
            ]
              .filter(Boolean)
              .join("\n"),
          });

          const answer = yield* ask(waitName, {
            kind: "expand",
            title: askTitle,
            choices: ["approve", "approve-ultracode", "stop"],
            data: {
              summary: storedPlan.summary,
              planFile: planDocPath,
              ...(storedPlan.artifacts?.length ? { artifacts: storedPlan.artifacts } : {}),
              nextStages: preview,
            },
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
              ...storedPlan,
              summary: `${storedPlan.summary}\n\nUser approval note: ${answer.value.reason}`,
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
            return yield* stop(
              `Loop fix blocked at ${stage.id} round ${round}: ${fixed.value.summary}`,
            );
          }
        }

        if (passed) {
          yield* notifyEvent(`${prefix}/loop-done-notify`, {
            level: "stage",
            desktopTitle: `T3 Flow · ${payload.title}`,
            desktopBody: `Loop "${stage.id}" checks passed.`,
            statusLine: `DONE loop \`${stage.id}\` (checks passed)`,
            threadMessage: [
              "[dynamic-flow event: stage-done]",
              `Run: ${run.id} (${payload.title})`,
              `Stage: ${stage.id} (all checks passed)`,
              `Status log: ${join(runDir, "status.md")}`,
              "",
              "Relay a concise 2-3 line progress update to the user. Do not run tools or start extra work.",
            ].join("\n"),
          });
        } else {
          const waitName = `${prefix}/loop-ask-${stage.id}`;
          const askTitle = `Checks in ${stage.id} still failing after ${maxRounds} round(s). Continue anyway?`;
          const checkArtifacts = checks.flatMap((c) => results[c.id]?.artifacts ?? []);

          yield* notifyEvent(`${prefix}/loop-fail-notify`, {
            level: "gate",
            desktopTitle: `T3 Flow Needs You · ${payload.title}`,
            desktopBody: askTitle,
            statusLine: `WAITING loop \`${stage.id}\` still failing after ${maxRounds} round(s)`,
            threadMessage: [
              "[dynamic-flow event: gate]",
              `Run: ${run.id} (${payload.title})`,
              `Loop: ${stage.id} — ${askTitle}`,
              "Choices: continue, stop",
              checkArtifacts.length > 0 ? `Artifacts: ${checkArtifacts.join(", ")}` : "",
              "",
              "Summarize the remaining failing check findings and ask the user whether to `continue` or `stop`.",
              `When they reply, submit via: t3 workflow signal '{"choice":"<choice>","reason":"<optional note>"}' --run ${run.id} --wait ${waitName}`,
            ]
              .filter(Boolean)
              .join("\n"),
          });

          const answer = yield* ask(waitName, {
            kind: "loop",
            title: askTitle,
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

    return { goal: payload.goal, runDir, results };
  }),
);
