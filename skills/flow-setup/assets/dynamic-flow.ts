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
const MAX_EXPAND_DEPTH = 3;

const ActionName = Schema.Literals([
  "explore",
  "research",
  "plan",
  "design",
  "implement",
  "verify",
  "review",
  "debug",
  "write",
]);

const EffortLevel = Schema.Literals(["low", "medium", "high", "xhigh", "max", "ultra"]);

const NotifyMode = Schema.Literals(["gates", "stages", "off"]);

const SafeguardMode = Schema.Literals(["auto", "preemptive"]);

const ModelOptionSpec = Schema.Struct({
  id: Schema.String,
  value: Schema.String,
});

const ModelSpec = Schema.Struct({
  instanceId: Schema.String,
  model: Schema.String,
  options: Schema.optional(Schema.Array(ModelOptionSpec)),
});

const PresetSpec = Schema.Struct({
  instanceId: Schema.String,
  model: Schema.String,
  defaultEffort: Schema.optional(EffortLevel),
  options: Schema.optional(Schema.Array(ModelOptionSpec)),
});

const FallbackRouteSpec = Schema.Struct({
  preset: Schema.optional(Schema.String),
  model: Schema.optional(ModelSpec),
  effort: Schema.optional(EffortLevel),
});

const RoleRouteSpec = Schema.Struct({
  preset: Schema.optional(Schema.String),
  model: Schema.optional(ModelSpec),
  effort: Schema.optional(EffortLevel),
  council: Schema.optional(Schema.Array(Schema.String)),
  crossProviderFallback: Schema.optional(FallbackRouteSpec),
});

const NodeSpec = Schema.Struct({
  id: Schema.String,
  action: ActionName,
  role: Schema.optional(Schema.String),
  lenses: Schema.optional(Schema.Array(Schema.String)),
  task: Schema.String,
  inputsFrom: Schema.optional(Schema.Array(Schema.String)),
  preset: Schema.optional(Schema.String),
  effort: Schema.optional(EffortLevel),
  model: Schema.optional(ModelSpec),
  councilSeat: Schema.optional(Schema.Number),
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

const StageKind = Schema.Literals(["agents", "ask", "expand", "loop", "milestone"]);

const ExpandedStageSpec = Schema.Struct({
  id: Schema.String,
  kind: Schema.optional(StageKind),
  // agents
  mode: Schema.optional(Schema.Literals(["serial", "parallel"])),
  concurrency: Schema.optional(Schema.Number),
  nodes: Schema.optional(Schema.Array(NodeSpec)),
  // ask / milestone
  title: Schema.optional(Schema.String),
  choices: Schema.optional(Schema.Array(Schema.String)),
  inputsFrom: Schema.optional(Schema.Array(Schema.String)),
  timeout: Schema.optional(Schema.String),
  summary: Schema.optional(Schema.String),
  nextTitle: Schema.optional(Schema.String),
  // expand
  planner: Schema.optional(NodeSpec),
  confirm: Schema.optional(Schema.Boolean),
  askTitle: Schema.optional(Schema.String),
  // loop
  maxRounds: Schema.optional(Schema.Number),
  checks: Schema.optional(Schema.Array(NodeSpec)),
  fix: Schema.optional(NodeSpec),
});

const StageSpec = Schema.Struct({
  id: Schema.String,
  kind: StageKind,
  // agents
  mode: Schema.optional(Schema.Literals(["serial", "parallel"])),
  concurrency: Schema.optional(Schema.Number),
  nodes: Schema.optional(Schema.Array(NodeSpec)),
  // ask / milestone
  title: Schema.optional(Schema.String),
  choices: Schema.optional(Schema.Array(Schema.String)),
  inputsFrom: Schema.optional(Schema.Array(Schema.String)),
  timeout: Schema.optional(Schema.String),
  summary: Schema.optional(Schema.String),
  nextTitle: Schema.optional(Schema.String),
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
  modelsConfigPath: Schema.optional(Schema.String),
  profile: Schema.optional(Schema.String),
  presets: Schema.optional(Schema.Record(Schema.String, PresetSpec)),
  roleDefaults: Schema.optional(Schema.Record(Schema.String, RoleRouteSpec)),
  defaultUltracode: Schema.optional(Schema.Boolean),
  safeguardMode: Schema.optional(SafeguardMode),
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

type EffortName = "low" | "medium" | "high" | "xhigh" | "max" | "ultra";

type ResolvedModel = {
  instanceId: string;
  model: string;
  options?: Array<{ id: string; value: string | boolean }>;
};

type PresetEntry = {
  instanceId: string;
  model: string;
  defaultEffort?: EffortName;
  options?: ReadonlyArray<{ id: string; value: string | boolean }>;
};

type RouteEntry = {
  preset?: string;
  model?: ResolvedModel;
  effort?: EffortName;
  council?: ReadonlyArray<string>;
  crossProviderFallback?: {
    preset?: string;
    model?: ResolvedModel;
    effort?: EffortName;
  };
};

type ProfileEntry = {
  description?: string;
  roles: Record<string, RouteEntry>;
  actions?: Record<string, RouteEntry>;
  council?: ReadonlyArray<string>;
};

type SafeguardFallbackEntry = {
  instanceId?: string;
  model?: string;
  preset?: string;
};

type FlowModelsConfig = {
  version: number;
  defaultProfile: string;
  presets: Record<string, PresetEntry>;
  safeguardFallbacks?: Record<string, SafeguardFallbackEntry | string>;
  actionToRole: Record<string, string>;
  profiles: Record<string, ProfileEntry>;
};

const BUILTIN_FLOW_MODELS: FlowModelsConfig = {
  version: 1,
  defaultProfile: "multi",
  presets: {
    opus: { instanceId: "claudeAgent", model: "claude-opus-5-6", defaultEffort: "high" },
    opus55: { instanceId: "claudeAgent", model: "claude-opus-5-5", defaultEffort: "high" },
    sonnet: { instanceId: "claudeAgent", model: "claude-sonnet-5-6", defaultEffort: "medium" },
    fable: { instanceId: "claudeAgent", model: "claude-fable-5-2", defaultEffort: "high" },
    haiku: { instanceId: "claudeAgent", model: "claude-haiku-5-5", defaultEffort: "low" },
    astra: { instanceId: "codex", model: "gpt-6.3-astra", defaultEffort: "medium" },
    sol: { instanceId: "codex", model: "gpt-6.2-sol", defaultEffort: "medium" },
    luna: { instanceId: "codex", model: "gpt-6-luna", defaultEffort: "low" },
    neon: { instanceId: "antigravity", model: "gemini-4-neon", defaultEffort: "high" },
    helium: { instanceId: "antigravity", model: "gemini-helium", defaultEffort: "medium" },
    carbon: { instanceId: "antigravity", model: "gemini-4-carbon", defaultEffort: "high" },
    hydrogen: { instanceId: "antigravity", model: "gemini-4-hydrogen", defaultEffort: "medium" },
  },
  safeguardFallbacks: {
    "claudeAgent/claude-opus-5-6": {
      instanceId: "claudeAgent",
      model: "claude-opus-5-5",
    },
  },
  actionToRole: {
    explore: "explorer",
    research: "researcher",
    implement: "worker",
    verify: "verifier",
    write: "verifier",
    plan: "planner",
    design: "planner",
    review: "reviewer",
    debug: "reviewer",
  },
  profiles: {
    multi: {
      roles: {
        explorer: { preset: "helium", effort: "low" },
        worker: { preset: "astra", effort: "medium" },
        verifier: { preset: "sonnet", effort: "medium" },
        planner: { preset: "opus", effort: "high" },
        reviewer: {
          preset: "opus",
          effort: "high",
          crossProviderFallback: { preset: "astra", effort: "high" },
        },
        migrator: { preset: "astra", effort: "xhigh" },
        researcher: {
          preset: "opus",
          effort: "xhigh",
          council: ["opus", "astra", "neon"],
        },
        "hard-case": { preset: "opus", effort: "max" },
      },
      actions: {
        design: { preset: "neon", effort: "high" },
        debug: { preset: "astra", effort: "high" },
      },
    },
    claude: {
      roles: {
        explorer: { preset: "opus", effort: "low" },
        worker: { preset: "opus", effort: "medium" },
        verifier: { preset: "opus", effort: "medium" },
        planner: { preset: "opus", effort: "high" },
        reviewer: { preset: "opus", effort: "high" },
        migrator: { preset: "opus", effort: "xhigh" },
        researcher: {
          preset: "opus",
          effort: "xhigh",
          council: ["opus", "sonnet", "fable"],
        },
        "hard-case": { preset: "opus", effort: "max" },
      },
    },
    codex: {
      roles: {
        explorer: { preset: "astra", effort: "low" },
        worker: { preset: "astra", effort: "medium" },
        verifier: { preset: "astra", effort: "medium" },
        planner: { preset: "astra", effort: "high" },
        reviewer: { preset: "astra", effort: "high" },
        migrator: { preset: "astra", effort: "xhigh" },
        researcher: {
          preset: "astra",
          effort: "xhigh",
          council: ["astra", "sol", "astra"],
        },
        "hard-case": { preset: "astra", effort: "max" },
      },
    },
    antigravity: {
      roles: {
        explorer: { preset: "helium", effort: "low" },
        worker: { preset: "helium", effort: "medium" },
        verifier: { preset: "helium", effort: "medium" },
        planner: { preset: "neon", effort: "high" },
        reviewer: { preset: "neon", effort: "high" },
        migrator: { preset: "neon", effort: "xhigh" },
        researcher: {
          preset: "neon",
          effort: "xhigh",
          council: ["neon", "carbon", "helium"],
        },
        "hard-case": { preset: "neon", effort: "xhigh" },
      },
    },
    budget: {
      roles: {
        explorer: { preset: "helium", effort: "low" },
        worker: { preset: "sol", effort: "medium" },
        verifier: { preset: "haiku", effort: "medium" },
        planner: { preset: "sonnet", effort: "high" },
        reviewer: {
          preset: "sonnet",
          effort: "high",
          crossProviderFallback: { preset: "sol", effort: "high" },
        },
        migrator: { preset: "astra", effort: "high" },
        researcher: {
          preset: "sonnet",
          effort: "xhigh",
          council: ["sonnet", "sol", "helium"],
        },
        "hard-case": { preset: "opus", effort: "high" },
      },
    },
  },
};

function mergeFlowModelsConfig(
  base: FlowModelsConfig,
  override: Partial<FlowModelsConfig>,
): FlowModelsConfig {
  const mergedProfiles: Record<string, ProfileEntry> = {};
  for (const [name, prof] of Object.entries(base.profiles)) {
    mergedProfiles[name] = {
      ...(prof.description ? { description: prof.description } : {}),
      roles: { ...prof.roles },
      ...(prof.actions ? { actions: { ...prof.actions } } : {}),
      ...(prof.council ? { council: [...prof.council] } : {}),
    };
  }
  if (override.profiles) {
    for (const [name, prof] of Object.entries(override.profiles)) {
      const existing = mergedProfiles[name];
      const mergedRoles: Record<string, RouteEntry> = {
        ...(existing?.roles ?? {}),
        ...(prof.roles ?? {}),
      };
      // Preserve backward compatibility with legacy profile-level `council` overrides
      // when `roles.researcher` was not explicitly overridden.
      if (prof.council && prof.council.length > 0 && !prof.roles?.researcher) {
        const baseResearcher = mergedRoles.researcher;
        mergedRoles.researcher = {
          ...(baseResearcher ?? {}),
          preset: prof.council[0] ?? baseResearcher?.preset,
          effort: baseResearcher?.effort ?? "xhigh",
          council: [...prof.council],
        };
      }
      mergedProfiles[name] = {
        ...(existing?.description ? { description: existing.description } : {}),
        ...(prof.description ? { description: prof.description } : {}),
        roles: mergedRoles,
        ...(existing?.actions || prof.actions
          ? { actions: { ...(existing?.actions ?? {}), ...(prof.actions ?? {}) } }
          : {}),
        ...(prof.council
          ? { council: [...prof.council] }
          : existing?.council
            ? { council: [...existing.council] }
            : {}),
      };
    }
  }
  return {
    version: override.version ?? base.version,
    defaultProfile: override.defaultProfile ?? base.defaultProfile,
    presets: { ...base.presets, ...(override.presets ?? {}) },
    safeguardFallbacks: {
      ...(base.safeguardFallbacks ?? {}),
      ...(override.safeguardFallbacks ?? {}),
    },
    actionToRole: { ...base.actionToRole, ...(override.actionToRole ?? {}) },
    profiles: mergedProfiles,
  };
}

function tryReadJsonConfig(filePath: string): Partial<FlowModelsConfig> | null {
  if (!existsSync(filePath)) return null;
  try {
    const parsed = JSON.parse(readFileSync(filePath, "utf8"));
    if (parsed && typeof parsed === "object") {
      return parsed as Partial<FlowModelsConfig>;
    }
  } catch {
    // Ignore malformed optional config file; fall back safely.
  }
  return null;
}

function loadFlowModelsConfig(opts: {
  project: string;
  modelsConfigPath?: string;
  profile?: string;
  presets?: Record<string, PresetEntry>;
  roleDefaults?: Record<string, RouteEntry>;
}): { config: FlowModelsConfig; activeProfile: string } {
  let config = mergeFlowModelsConfig(BUILTIN_FLOW_MODELS, {});

  const globalPath = opts.modelsConfigPath || join(homedir(), ".t3", "flow-models.json");
  const globalCfg = tryReadJsonConfig(globalPath);
  if (globalCfg) config = mergeFlowModelsConfig(config, globalCfg);

  const projectCfg = tryReadJsonConfig(join(opts.project, ".t3", "flow-models.json"));
  if (projectCfg) config = mergeFlowModelsConfig(config, projectCfg);

  if (opts.presets) {
    config = mergeFlowModelsConfig(config, { presets: opts.presets });
  }

  const activeProfile =
    opts.profile && config.profiles[opts.profile]
      ? opts.profile
      : config.profiles[config.defaultProfile]
        ? config.defaultProfile
        : "multi";

  if (opts.roleDefaults) {
    const currentProf = config.profiles[activeProfile] ?? { roles: {} };
    config = mergeFlowModelsConfig(config, {
      profiles: {
        [activeProfile]: {
          ...currentProf,
          roles: { ...currentProf.roles, ...opts.roleDefaults },
        },
      },
    });
  }

  return { config, activeProfile };
}

function buildEffortOption(
  instanceId: string,
  modelId: string,
  effort?: EffortName,
): { id: string; value: string } | null {
  if (!effort) return null;
  if (instanceId === "claudeAgent") {
    const value = effort === "ultra" ? "max" : effort;
    return { id: "effort", value };
  }
  if (instanceId === "codex") {
    const value = modelId === "gpt-6-luna" && effort === "ultra" ? "max" : effort;
    return { id: "reasoningEffort", value };
  }
  if (instanceId === "antigravity") {
    if (modelId.startsWith("gemini-pro-orchestrator")) return null;
    if (modelId.includes("carbon") || modelId.startsWith("claude-")) {
      const value =
        effort === "xhigh" || effort === "max" || effort === "ultra" ? "high" : effort;
      return { id: "thought_level", value };
    }
    const value = effort === "max" || effort === "ultra" ? "xhigh" : effort;
    return { id: "thought_level", value };
  }
  return { id: "effort", value: effort === "ultra" ? "max" : effort };
}

function isEffortOptionId(id: string): boolean {
  return id === "effort" || id === "reasoningEffort" || id === "thought_level";
}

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
  maxStdoutBytes = 4_000,
): Promise<{ ok: boolean; code: number | null; stdout: string; stderr: string }> {
  return new Promise((resolve) => {
    let settled = false;
    let stdout = "";
    let stderr = "";
    const finish = (ok: boolean, code: number | null, errText?: string) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      const finalErr = errText !== undefined ? errText : stderr;
      resolve({ ok, code, stdout: stdout.trim(), stderr: finalErr.trim() });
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
      const tail = (stderr || stdout).trim().slice(0, 500);
      finish(false, null, `timed out after ${timeoutMs}ms${tail ? ` (${tail})` : ""}`);
    }, timeoutMs);
    child.stdout?.on("data", (chunk: Buffer | string) => {
      if (stdout.length < maxStdoutBytes) stdout += String(chunk);
    });
    child.stderr?.on("data", (chunk: Buffer | string) => {
      if (stderr.length < 4_000) stderr += String(chunk);
    });
    child.on("error", (err: Error) => finish(false, null, err.message));
    child.on("close", (code: number | null) => finish(code === 0, code));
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
      `WARN thread-notify failed (code=${res.code ?? "null"}): ${res.stderr || res.stdout || "unknown error"}`,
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

const FailureInspection = Schema.Struct({
  failFast: Schema.Boolean,
  kind: Schema.Literals(["refusal", "empty_output", "other"]),
  detail: Schema.String,
});

type FailureInspectionResult = {
  failFast: boolean;
  kind: "refusal" | "empty_output" | "other";
  detail: string;
};

const REFUSAL_PATTERNS: ReadonlyArray<RegExp> = [
  /\bapi_key_safeguard_paused\b/i,
  /\bsafeguard_notice\b/i,
  /\bsafety_classifier\b/i,
  /\brefusal_source\b/i,
  /\bstop_reason["']?\s*[:=]\s*["']?refusal\b/i,
  /anthropic\.com\/legal\/aup\b/i,
  /API Error:[^\n]*can['’]t help with this/i,
  /can['’]t help with this\.\s*Start a new session/i,
  /\bcontent_filter\b/i,
  /\bcontent_policy_violation\b/i,
  /\bPROHIBITED_CONTENT\b/,
  /\bfinish_reason["']?\s*[:=]\s*["']?(?:SAFETY|PROHIBITED_CONTENT|BLOCKLIST|RECITATION)\b/i,
  /\b(?:violat(?:es?|ing)|blocked by)\b[^\n]{0,80}\b(?:usage policy|acceptable use policy|safety polic|content policy)\b/i,
  /\b(?:safety|safeguard)\s+(?:refusal|block|pause|circuit[- ]?breaker)\b/i,
];

function detectRefusalText(text: string): boolean {
  if (!text) return false;
  return REFUSAL_PATTERNS.some((re) => re.test(text));
}

function compactOneLine(text: string, maxChars = 400): string {
  const cleaned = text.replace(/\s+/g, " ").trim();
  return cleaned.length > maxChars ? `${cleaned.slice(0, maxChars - 1)}…` : cleaned;
}

function extractThreadId(thread: unknown): string | null {
  if (!thread) return null;
  if (typeof thread === "string") return thread || null;
  if (typeof thread === "object") {
    const rec = thread as Record<string, unknown>;
    if (typeof rec.threadId === "string" && rec.threadId) return rec.threadId;
    if (typeof rec.id === "string" && rec.id) return rec.id;
  }
  return null;
}

async function inspectAgentFailure(
  reason: string,
  thread: unknown,
): Promise<FailureInspectionResult> {
  if (detectRefusalText(reason)) {
    return { failFast: true, kind: "refusal", detail: compactOneLine(reason) };
  }

  const threadId = extractThreadId(thread);
  if (!threadId) {
    return { failFast: false, kind: "other", detail: compactOneLine(reason) };
  }

  const res = await runChildAsync(
    findT3Bin(),
    ["thread", "show", "--json", "--messages", "4", threadId],
    10_000,
    2_000_000,
  );
  if (!res.ok || !res.stdout) {
    return { failFast: false, kind: "other", detail: compactOneLine(reason) };
  }

  try {
    const parsed = JSON.parse(res.stdout) as {
      thread?: { status?: string };
      messages?: ReadonlyArray<{ role?: string; text?: string }>;
      error?: string | null;
    };

    const threadErr = typeof parsed.error === "string" ? parsed.error.trim() : "";
    if (threadErr && detectRefusalText(threadErr)) {
      return { failFast: true, kind: "refusal", detail: compactOneLine(threadErr) };
    }

    const assistantTexts = Array.isArray(parsed.messages)
      ? parsed.messages
          .filter((m) => m?.role === "assistant" && typeof m.text === "string")
          .map((m) => m.text!.trim())
          .filter(Boolean)
      : [];

    for (let i = assistantTexts.length - 1; i >= 0; i--) {
      if (detectRefusalText(assistantTexts[i])) {
        return { failFast: true, kind: "refusal", detail: compactOneLine(assistantTexts[i]) };
      }
    }

    // Silent empty-output failure (e.g., upstream output_tokens = 0 with no assistant text and no non-refusal error).
    if (
      assistantTexts.length === 0 &&
      !threadErr &&
      (parsed.thread?.status === "failed" ||
        /turn was cut short|did not return a result/i.test(reason))
    ) {
      return {
        failFast: true,
        kind: "empty_output",
        detail: `empty assistant output (${compactOneLine(reason)})`,
      };
    }

    if (threadErr) {
      return {
        failFast: false,
        kind: "other",
        detail: `${compactOneLine(reason, 180)} — ${compactOneLine(threadErr, 260)}`,
      };
    }
  } catch {
    // Ignore malformed CLI JSON and fall back to the original failure reason.
  }

  return { failFast: false, kind: "other", detail: compactOneLine(reason) };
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

function formatNodePlanLines(n: NodeInput, defaultUltracode?: boolean): Array<string> {
  const lenses = n.lenses?.length ? ` +${n.lenses.join(", +")}` : "";
  const roleTag = n.role ? ` | role: \`${n.role}\`` : "";
  const seatTag = n.councilSeat !== undefined ? ` | seat: \`${n.councilSeat}\`` : "";
  const preset = n.preset ?? (n.model ? `${n.model.instanceId}/${n.model.model}` : "profile-default");
  const effortTag = n.effort ? ` | effort: \`${n.effort}\`` : "";
  const ultra = n.ultracode ?? defaultUltracode ?? false;
  const ws = n.workspace ?? "root";
  const timeout = n.timeout ?? "45 minutes";
  const rt = n.runtimeMode ?? "default";
  return [
    `- **\`${n.id}\`** (\`${n.action}\`${lenses})${roleTag}${seatTag} | model: \`${preset}\`${effortTag} | ultracode: \`${ultra}\` | workspace: \`${ws}\` | runtimeMode: \`${rt}\` | timeout: \`${timeout}\``,
    `  - Task: ${n.task.replace(/\s+/g, " ").trim()}`,
  ];
}

function normalizeExpandedStage(es: ExpandedStageInput): StageInput {
  return {
    ...es,
    kind: es.kind ?? "agents",
  };
}

function applyUltracodeToStage(st: StageInput): StageInput {
  return {
    ...st,
    ...(st.nodes ? { nodes: st.nodes.map((n) => ({ ...n, ultracode: true })) } : {}),
    ...(st.checks ? { checks: st.checks.map((n) => ({ ...n, ultracode: true })) } : {}),
    ...(st.fix ? { fix: { ...st.fix, ultracode: true } } : {}),
    ...(st.planner ? { planner: { ...st.planner, ultracode: true } } : {}),
  };
}

function summarizeStagePreview(st: StageInput, defaultUltracode?: boolean): Record<string, unknown> {
  const fmtNode = (n: NodeInput) => ({
    id: n.id,
    action: n.action,
    ...(n.role ? { role: n.role } : {}),
    ...(n.councilSeat !== undefined ? { councilSeat: n.councilSeat } : {}),
    lenses: n.lenses ?? [],
    preset: n.preset ?? "profile-default",
    ...(n.effort ? { effort: n.effort } : {}),
    ultracode: n.ultracode ?? defaultUltracode ?? false,
    workspace: n.workspace ?? "root",
    runtimeMode: n.runtimeMode ?? "default",
    timeout: n.timeout ?? "45 minutes",
  });
  if (st.kind === "loop") {
    return {
      id: st.id,
      kind: "loop",
      maxRounds: st.maxRounds ?? 2,
      checks: (st.checks ?? []).map(fmtNode),
      ...(st.fix ? { fix: fmtNode(st.fix) } : {}),
    };
  }
  if (st.kind === "expand") {
    return {
      id: st.id,
      kind: "expand",
      confirm: st.confirm !== false,
      ...(st.askTitle ? { askTitle: st.askTitle } : {}),
      ...(st.planner ? { planner: fmtNode(st.planner) } : {}),
    };
  }
  if (st.kind === "ask") {
    return {
      id: st.id,
      kind: "ask",
      title: st.title ?? `Approve stage ${st.id}?`,
      choices: st.choices ?? ["continue", "stop"],
    };
  }
  if (st.kind === "milestone") {
    return {
      id: st.id,
      kind: "milestone",
      title: st.title ?? st.id,
      ...(st.nextTitle ? { nextTitle: st.nextTitle } : {}),
    };
  }
  return {
    id: st.id,
    kind: "agents",
    mode: st.mode ?? "serial",
    nodes: (st.nodes ?? []).map(fmtNode),
  };
}

function writeExpandedPlanDoc(
  runDir: string,
  stageId: string,
  summary: string,
  artifacts: ReadonlyArray<string> | undefined,
  nextStages: ReadonlyArray<StageInput>,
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
    if (st.kind === "loop") {
      lines.push("", `### Stage ${i + 1}: \`${st.id}\` (loop ≤ ${st.maxRounds ?? 2})`);
      lines.push("**Checks:**");
      for (const c of st.checks ?? []) {
        lines.push(...formatNodePlanLines(c, defaultUltracode));
      }
      if (st.fix) {
        lines.push("**Fix (on needs_changes):**");
        lines.push(...formatNodePlanLines(st.fix, defaultUltracode));
      }
    } else if (st.kind === "expand") {
      const gateNote = st.confirm === false ? "auto-copilot, no approval gate" : "with approval gate";
      lines.push("", `### Stage ${i + 1}: \`${st.id}\` (expand · ${gateNote})`);
      if (st.planner) {
        lines.push(...formatNodePlanLines(st.planner, defaultUltracode));
      }
    } else if (st.kind === "ask") {
      const choices = st.choices?.length ? st.choices.join(", ") : "continue, stop";
      lines.push("", `### Stage ${i + 1}: \`${st.id}\` (ask)`);
      lines.push(`- Title: ${st.title ?? `Approve stage ${st.id}?`}`);
      lines.push(`- Choices: ${choices}`);
    } else if (st.kind === "milestone") {
      lines.push("", `### Stage ${i + 1}: \`${st.id}\` (milestone · auto-advance)`);
      lines.push(`- Milestone: ${st.title ?? st.id}`);
      if (st.nextTitle) lines.push(`- Auto-advances to: ${st.nextTitle}`);
      if (st.summary) lines.push(`- Note: ${st.summary}`);
    } else {
      const mode = st.mode ?? "serial";
      lines.push("", `### Stage ${i + 1}: \`${st.id}\` (agents · ${mode})`);
      for (const n of st.nodes ?? []) {
        lines.push(...formatNodePlanLines(n, defaultUltracode));
      }
    }
  }
  writeFileSync(filePath, lines.join("\n") + "\n", "utf8");
  return filePath;
}

function resolvePresetOrShorthand(
  presetKey: string,
  config: FlowModelsConfig,
): PresetEntry | null {
  if (config.presets[presetKey]) return config.presets[presetKey];
  const slashIdx = presetKey.indexOf("/");
  if (slashIdx > 0 && slashIdx < presetKey.length - 1) {
    return {
      instanceId: presetKey.slice(0, slashIdx),
      model: presetKey.slice(slashIdx + 1),
    };
  }
  return null;
}

function resolveRouteToBase(
  route: { preset?: string; model?: ResolvedModel; effort?: EffortName } | undefined,
  config: FlowModelsConfig,
): { base: ResolvedModel; routeEffort?: EffortName } | null {
  if (!route) return null;
  if (route.model) {
    return { base: route.model, routeEffort: route.effort };
  }
  if (route.preset) {
    const preset = resolvePresetOrShorthand(route.preset, config);
    if (preset) {
      return {
        base: {
          instanceId: preset.instanceId,
          model: preset.model,
          ...(preset.options ? { options: preset.options.map((o) => ({ ...o })) } : {}),
        },
        routeEffort: route.effort ?? preset.defaultEffort,
      };
    }
  }
  return null;
}

function resolveEffectiveRole(node: { action: string; role?: string }, config: FlowModelsConfig): string {
  return node.role ?? config.actionToRole[node.action] ?? "worker";
}

function resolveSafeguardFallbackTarget(
  entry: SafeguardFallbackEntry | string | undefined,
  config: FlowModelsConfig,
): { instanceId: string; model: string } | null {
  if (!entry) return null;
  if (typeof entry === "string") {
    const preset = resolvePresetOrShorthand(entry, config);
    return preset ? { instanceId: preset.instanceId, model: preset.model } : null;
  }
  if (entry.instanceId && entry.model) {
    return { instanceId: entry.instanceId, model: entry.model };
  }
  if (entry.preset) {
    const preset = resolvePresetOrShorthand(entry.preset, config);
    return preset ? { instanceId: preset.instanceId, model: preset.model } : null;
  }
  return null;
}

function rewriteModelWithFallback(
  model: ResolvedModel,
  target: { instanceId: string; model: string },
): ResolvedModel {
  const existingOptions = model.options ?? [];
  const existingEffortOpt = existingOptions.find(
    (o) => isEffortOptionId(o.id) && typeof o.value === "string",
  );
  const existingEffort = existingEffortOpt ? (existingEffortOpt.value as EffortName) : undefined;
  const existingUltracodeOpt = existingOptions.find(
    (o) => o.id === "ultracode" && typeof o.value === "boolean",
  );

  const preserved: Array<{ id: string; value: string | boolean }> =
    target.instanceId === model.instanceId
      ? existingOptions
          .filter((o) => !isEffortOptionId(o.id) && o.id !== "ultracode")
          .map((o) => ({ id: o.id, value: o.value }))
      : [];

  const effortOpt = buildEffortOption(target.instanceId, target.model, existingEffort);
  if (effortOpt) preserved.push(effortOpt);

  if (target.instanceId === "claudeAgent") {
    preserved.push({
      id: "ultracode",
      value: existingUltracodeOpt ? Boolean(existingUltracodeOpt.value) : false,
    });
  }

  return preserved.length > 0
    ? { instanceId: target.instanceId, model: target.model, options: preserved }
    : { instanceId: target.instanceId, model: target.model };
}

function applyActiveDowngrade(
  model: ResolvedModel,
  activeDowngrades?: Record<string, { instanceId: string; model: string }>,
): ResolvedModel {
  if (!activeDowngrades) return model;
  const key = `${model.instanceId}/${model.model}`;
  const target = activeDowngrades[key];
  if (!target || `${target.instanceId}/${target.model}` === key) return model;
  return rewriteModelWithFallback(model, target);
}

function resolveModel(
  node: {
    action: string;
    role?: string;
    preset?: string;
    effort?: EffortName;
    model?: ResolvedModel;
    councilSeat?: number;
    ultracode?: boolean;
  },
  modelsState: { config: FlowModelsConfig; activeProfile: string },
  lastImplementerInstanceId?: string,
  defaultUltracode?: boolean,
  councilSeatIndex?: number,
  activeDowngrades?: Record<string, { instanceId: string; model: string }>,
): ResolvedModel {
  const { config, activeProfile } = modelsState;
  const prof = config.profiles[activeProfile] ?? config.profiles.multi ?? BUILTIN_FLOW_MODELS.profiles.multi;
  const effectiveRole = resolveEffectiveRole(node, config);

  let base: ResolvedModel | null = null;
  let desiredEffort: EffortName | undefined = node.effort;

  if (node.model) {
    base = node.model;
  } else if (node.preset) {
    const preset = resolvePresetOrShorthand(node.preset, config);
    if (preset) {
      base = {
        instanceId: preset.instanceId,
        model: preset.model,
        ...(preset.options ? { options: preset.options.map((o) => ({ ...o })) } : {}),
      };
      desiredEffort = node.effort ?? preset.defaultEffort;
    }
  }

  if (!base) {
    // Explicit node.role takes precedence over action override; inferred role allows profile action override (e.g. design -> neon).
    const route = node.role
      ? (prof.roles[node.role] ?? prof.actions?.[node.action])
      : (prof.actions?.[node.action] ?? prof.roles[effectiveRole]);

    const councilList =
      route?.council && route.council.length > 0
        ? route.council
        : effectiveRole === "researcher" && prof.council && prof.council.length > 0
          ? prof.council
          : undefined;

    let resolved: { base: ResolvedModel; routeEffort?: EffortName } | null = null;
    if (councilList && councilList.length > 0) {
      const rawIdx =
        node.councilSeat !== undefined
          ? Math.max(0, Math.floor(node.councilSeat) - 1)
          : (councilSeatIndex ?? 0);
      const seatPresetKey = councilList[rawIdx % councilList.length];
      resolved = resolveRouteToBase(
        { preset: seatPresetKey, effort: route?.effort ?? "xhigh" },
        config,
      );
    } else {
      resolved = resolveRouteToBase(route, config);
    }

    // Keep review cross-provider from the implementer when the profile configures a crossProviderFallback.
    if (
      resolved &&
      (effectiveRole === "reviewer" || node.action === "review") &&
      lastImplementerInstanceId &&
      resolved.base.instanceId === lastImplementerInstanceId &&
      route?.crossProviderFallback
    ) {
      const flipped = resolveRouteToBase(route.crossProviderFallback, config);
      if (flipped) resolved = flipped;
    }

    if (resolved) {
      base = resolved.base;
      desiredEffort = node.effort ?? resolved.routeEffort;
    } else {
      const fallbackPreset = config.presets.sonnet ?? BUILTIN_FLOW_MODELS.presets.sonnet;
      base = { instanceId: fallbackPreset.instanceId, model: fallbackPreset.model };
      desiredEffort = node.effort ?? fallbackPreset.defaultEffort;
    }
  }

  const options: Array<{ id: string; value: string | boolean }> = (base.options ?? []).map((o) => ({
    id: o.id,
    value: o.value,
  }));

  const effortOpt = buildEffortOption(base.instanceId, base.model, desiredEffort);
  const withoutEffort = effortOpt ? options.filter((o) => !isEffortOptionId(o.id)) : options;
  if (effortOpt) withoutEffort.push(effortOpt);

  let resolvedModel: ResolvedModel;
  if (base.instanceId === "claudeAgent") {
    const filtered = withoutEffort.filter((o) => o.id !== "ultracode");
    filtered.push({ id: "ultracode", value: node.ultracode ?? defaultUltracode ?? false });
    resolvedModel = { instanceId: base.instanceId, model: base.model, options: filtered };
  } else {
    resolvedModel =
      withoutEffort.length > 0
        ? { instanceId: base.instanceId, model: base.model, options: withoutEffort }
        : { instanceId: base.instanceId, model: base.model };
  }
  return applyActiveDowngrade(resolvedModel, activeDowngrades);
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
    role?: string;
    lenses?: ReadonlyArray<string>;
    task: string;
    inputsFrom?: ReadonlyArray<string>;
    ultracode?: boolean;
  };
  effectiveRole: string;
  skillsMap: Record<string, string>;
  results: Record<string, StoredResult>;
  runDir: string;
  extraInstruction?: string;
}): string {
  const { goal, node, effectiveRole, skillsMap, results, runDir, extraInstruction } = opts;
  const skillNames = [node.action, ...(node.lenses ?? [])];
  const skillBlocks = skillNames.map((name) => {
    const body = skillsMap[name];
    return body ? `### Skill: ${name}\n${body}` : `### Skill: ${name}\nFollow the \`/${name}\` skill.`;
  });

  const boundaryLines = [
    "- You are a single atomic node inside a T3 `dynamic-flow` run. Stay focused on this node's scoped task.",
    "- Synchronous, non-conflicting subagents that finish within your turn (e.g., read-only `explorer` helpers, or disjoint edits inside your own isolated worktree) are fine.",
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
    `# Node (${node.id} · role: ${effectiveRole} · ${skillNames.join(" + ")})\n${node.task}`,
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
  role?: string;
  lenses?: ReadonlyArray<string>;
  task: string;
  inputsFrom?: ReadonlyArray<string>;
  preset?: string;
  effort?: EffortName;
  model?: ResolvedModel;
  councilSeat?: number;
  ultracode?: boolean;
  workspace?: "root" | "worktree";
  baseRef?: string;
  startFromOrigin?: boolean;
  runtimeMode?: "full-access" | "auto" | "auto-accept-edits" | "approval-required";
  interactionMode?: "default" | "plan";
  timeout?: string;
};

type StageKindName = "agents" | "ask" | "expand" | "loop" | "milestone";

type ExpandedStageInput = {
  id: string;
  kind?: StageKindName;
  mode?: "serial" | "parallel";
  concurrency?: number;
  nodes?: ReadonlyArray<NodeInput>;
  title?: string;
  choices?: ReadonlyArray<string>;
  inputsFrom?: ReadonlyArray<string>;
  timeout?: string;
  summary?: string;
  nextTitle?: string;
  planner?: NodeInput;
  confirm?: boolean;
  askTitle?: string;
  maxRounds?: number;
  checks?: ReadonlyArray<NodeInput>;
  fix?: NodeInput;
};

type StageInput = Omit<ExpandedStageInput, "kind"> & {
  kind: StageKindName;
};

type PayloadInput = {
  title: string;
  project: string;
  goal: string;
  tags?: ReadonlyArray<string>;
  skillsDir?: string;
  artifactsDir?: string;
  modelsConfigPath?: string;
  profile?: string;
  presets?: Record<string, PresetEntry>;
  roleDefaults?: Record<string, RouteEntry>;
  defaultUltracode?: boolean;
  safeguardMode?: "auto" | "preemptive";
  notifyThreadId?: string;
  notifyMode?: "gates" | "stages" | "off";
  desktopNotify?: boolean;
  stages: ReadonlyArray<StageInput>;
};

export default workflow(
  "dynamic-flow",
  {
    version: 4,
    payload: FlowPayload,
    asks: {
      gate: "Workflow gate",
      expand: "Approve dynamic stages",
      loop: "Loop resolution",
      failure: "Failed node recovery",
      blocked: "Blocked node recovery",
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

    const modelsConfigJson = yield* step(
      "load-models-config",
      { returns: Schema.String },
      Effect.gen(function* () {
        const loaded = loadFlowModelsConfig({
          project: payload.project,
          modelsConfigPath: payload.modelsConfigPath,
          profile: payload.profile,
          presets: payload.presets,
          roleDefaults: payload.roleDefaults,
        });
        return JSON.stringify(loaded);
      }),
    );
    const modelsState = JSON.parse(modelsConfigJson) as {
      config: FlowModelsConfig;
      activeProfile: string;
    };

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
        level: "stage" | "milestone" | "gate";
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
          (opts.level === "gate" || opts.level === "milestone" || notifyMode === "stages");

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
    const milestoneNodeIds: Array<string> = [];
    const recordMilestoneNode = (id: string) => {
      if (!milestoneNodeIds.includes(id)) milestoneNodeIds.push(id);
    };
    let lastImplementerInstanceId: string | undefined = undefined;
    const activeDowngrades: Record<string, { instanceId: string; model: string }> = {};
    if (payload.safeguardMode === "preemptive" && modelsState.config.safeguardFallbacks) {
      for (const [fromKey, entry] of Object.entries(modelsState.config.safeguardFallbacks)) {
        const target = resolveSafeguardFallbackTarget(entry, modelsState.config);
        if (target && `${target.instanceId}/${target.model}` !== fromKey) {
          activeDowngrades[fromKey] = target;
        }
      }
      const pairs = Object.entries(activeDowngrades).map(
        ([fromKey, t]) => `${fromKey} -> ${t.instanceId}/${t.model}`,
      );
      if (pairs.length > 0) {
        yield* step.try(
          "preemptive-safeguard-log",
          { returns: Schema.Void },
          Effect.gen(function* () {
            appendStatusLine(
              runDir,
              `SAFEGUARD-PREEMPTIVE active for this run: ${pairs.join(", ")}`,
            );
          }),
        );
      }
    }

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
        let currentModel = applyActiveDowngrade(opts.model, activeDowngrades);

        while (true) {
          currentModel = applyActiveDowngrade(currentModel, activeDowngrades);
          const stepName = attempt === 1 ? opts.baseStepName : `${opts.baseStepName}#${attempt}`;
          const taskText = retryGuidance
            ? `${opts.node.task}\n\nRetry guidance (attempt #${attempt}): ${retryGuidance}`
            : opts.node.task;
          const effectiveRole = resolveEffectiveRole(opts.node, modelsState.config);
          const brief = buildBrief({
            goal: payload.goal,
            node: {
              ...opts.node,
              task: taskText,
              ultracode: opts.node.ultracode ?? payload.defaultUltracode,
            },
            effectiveRole,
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
            model: currentModel,
            workspace: buildWorkspace(opts.node),
            returns: opts.returnsSchema,
            timeout: opts.node.timeout ?? "45 minutes",
          };
          if (opts.node.runtimeMode) agentOpts.runtimeMode = opts.node.runtimeMode;
          if (opts.node.interactionMode) agentOpts.interactionMode = opts.node.interactionMode;

          const stopOnRefusal = (
            failedModel: ResolvedModel,
            kind: "refusal" | "empty_output",
            detail: string,
            childThreadRef: string | null,
          ) =>
            Effect.gen(function* () {
              const modelLabel = `${failedModel.instanceId}/${failedModel.model}`;
              const label = kind === "refusal" ? "Refusal/safeguard" : "Empty-output";
              yield* notifyEvent(`${stepName}/refusal-notify`, {
                level: "gate",
                desktopTitle: `T3 Flow Fail-Fast · ${payload.title}`,
                desktopBody: `${label} at ${opts.node.id} (${failedModel.model}) — stopped immediately to protect account.`,
                statusLine: `FAIL-FAST (${kind}) \`${opts.node.id}\` [${modelLabel}] (attempt #${attempt}): ${detail}`,
                threadMessage: [
                  "[dynamic-flow event: node-refusal]",
                  `Run: ${run.id} (${payload.title})`,
                  `Node: ${opts.node.id} (${opts.node.action}, attempt #${attempt})`,
                  `Model: ${modelLabel}`,
                  `Kind: ${kind}`,
                  `Detail: ${detail}`,
                  childThreadRef ? `Child thread: ${childThreadRef}` : "",
                  `Artifacts dir: ${runDir}`,
                  "",
                  "Fail-fast stopped this run immediately to avoid repeated upstream refusal/safeguard hits.",
                  "Report the exact refusal/empty-output detail to the user. Do NOT re-run the same prompt verbatim—revise the triggering prompt/skill wording or switch model before starting a new run.",
                ]
                  .filter(Boolean)
                  .join("\n"),
              });
              return yield* stop(
                `${label} fail-fast at ${opts.node.id} (${modelLabel}): ${detail}`,
              );
            });

          const trySafeguardDowngrade = (
            failedModel: ResolvedModel,
            kind: "refusal" | "empty_output",
            detail: string,
            childThreadRef: string | null,
          ) =>
            Effect.gen(function* () {
              const fromKey = `${failedModel.instanceId}/${failedModel.model}`;
              const fallbackEntry = modelsState.config.safeguardFallbacks?.[fromKey];
              const target = resolveSafeguardFallbackTarget(fallbackEntry, modelsState.config);
              if (!target || `${target.instanceId}/${target.model}` === fromKey) {
                return null;
              }
              activeDowngrades[fromKey] = target;
              const nextModel = rewriteModelWithFallback(failedModel, target);
              const toKey = `${nextModel.instanceId}/${nextModel.model}`;
              yield* notifyEvent(`${stepName}/downgrade-notify`, {
                level: "milestone",
                desktopTitle: `T3 Flow Auto-Downgrade · ${payload.title}`,
                desktopBody: `${failedModel.model} hit ${kind} at ${opts.node.id} → downgraded to ${nextModel.model} for this flow.`,
                statusLine: `AUTO-DOWNGRADE (${kind}) \`${opts.node.id}\`: ${fromKey} -> ${toKey} (applies to remainder of run) — ${detail}`,
                threadMessage: [
                  "[dynamic-flow event: model-downgraded]",
                  `Run: ${run.id} (${payload.title})`,
                  `Node: ${opts.node.id} (${opts.node.action}, attempt #${attempt})`,
                  `Downgrade: ${fromKey} -> ${toKey} (active for this node retry and all remaining nodes in this run)`,
                  `Trigger (${kind}): ${detail}`,
                  childThreadRef ? `Previous child thread: ${childThreadRef}` : "",
                  "",
                  "Relay a concise 1-2 line notice to the user that the flow automatically downgraded and is continuing without pausing. Do not stop the run or start extra work.",
                ]
                  .filter(Boolean)
                  .join("\n"),
              });
              return nextModel;
            });

          const attemptOut = yield* agent.try(stepName, agentOpts);
          if (attemptOut.outcome === "done") {
            const rawVal = attemptOut.value as {
              status?: string;
              summary?: string;
              artifacts?: ReadonlyArray<string>;
            };
            if (typeof rawVal?.summary === "string" && detectRefusalText(rawVal.summary)) {
              const childThreadRef = formatThreadRef(
                (attemptOut as Record<string, unknown>).thread,
              );
              const detail = compactOneLine(rawVal.summary);
              const downgraded = yield* trySafeguardDowngrade(
                currentModel,
                "refusal",
                detail,
                childThreadRef,
              );
              if (downgraded) {
                currentModel = downgraded;
                attempt += 1;
                continue;
              }
              return yield* stopOnRefusal(currentModel, "refusal", detail, childThreadRef);
            }
            if (rawVal?.status !== "blocked") {
              return { stepName, skipped: false, model: currentModel, value: attemptOut.value as T };
            }

            const storedBlocked = yield* maybeSpillNodeOutput(stepName, {
              status: "blocked",
              summary: rawVal.summary ?? "Node reported blocked without details.",
              artifacts: rawVal.artifacts,
            });
            const blockedWait = `${stepName}/blocked-ask`;
            const childThreadRef = formatThreadRef(
              (attemptOut as Record<string, unknown>).thread,
            );

            yield* notifyEvent(`${stepName}/blocked-notify`, {
              level: "gate",
              desktopTitle: `T3 Flow Blocked · ${payload.title}`,
              desktopBody: `Node ${opts.node.id} blocked (attempt #${attempt}): ${storedBlocked.summary.slice(0, 140)}`,
              statusLine: `BLOCKED \`${opts.node.id}\` (attempt #${attempt}): ${storedBlocked.summary.slice(0, 240)}`,
              threadMessage: [
                "[dynamic-flow event: node-blocked]",
                `Run: ${run.id} (${payload.title})`,
                `Node: ${opts.node.id} (${opts.node.action}, attempt #${attempt})`,
                `Blocker: ${storedBlocked.summary}`,
                storedBlocked.artifacts?.length
                  ? `Artifacts: ${storedBlocked.artifacts.join(", ")}`
                  : "",
                childThreadRef ? `Child thread: ${childThreadRef}` : "",
                `Artifacts dir: ${runDir}`,
                "",
                "Report this blocker concisely (reading any listed artifact file if needed) and ask the user to resolve it and pick: `retry`, `skip`, or `stop` (with optional guidance). The run stays paused here so `retry` resumes in place.",
                `Once they reply, submit via: t3 workflow signal '{"choice":"<choice>","reason":"<optional guidance>"}' --run ${run.id} --wait ${blockedWait}`,
              ]
                .filter(Boolean)
                .join("\n"),
            });

            const decision = yield* ask(blockedWait, {
              kind: "blocked",
              title: `Node "${opts.node.id}" is blocked (attempt #${attempt}). Retry, skip, or stop?`,
              choices: ["retry", "skip", "stop"],
              data: {
                nodeId: opts.node.id,
                attempt,
                summary: storedBlocked.summary,
                ...(storedBlocked.artifacts?.length ? { artifacts: storedBlocked.artifacts } : {}),
                ...(childThreadRef ? { childThread: childThreadRef } : {}),
              },
              timeout: "2 days",
            });

            if (Option.isNone(decision) || decision.value.choice === "stop") {
              return yield* stop(`Blocked at ${opts.node.id}: ${storedBlocked.summary}`);
            }
            if (decision.value.choice === "skip") {
              return {
                stepName,
                skipped: true,
                model: currentModel,
                skipReason: decision.value.reason,
                failReason: `blocked: ${storedBlocked.summary.slice(0, 300)}`,
                blockedArtifacts: storedBlocked.artifacts,
                value: undefined as T,
              };
            }
            const priorBlocker = storedBlocked.summary.slice(0, 600);
            retryGuidance = decision.value.reason
              ? `Previous attempt #${attempt} reported blocked (${priorBlocker}). User guidance: ${decision.value.reason}`
              : `Previous attempt #${attempt} reported blocked (${priorBlocker}). Blocker resolved; retry now.`;
            attempt += 1;
            continue;
          }

          const failWait = `${stepName}/fail-ask`;
          const childThreadRef = formatThreadRef(attemptOut.thread);
          const inspectionAttempt = yield* step.try(
            `${stepName}/refusal-check`,
            { returns: FailureInspection },
            Effect.promise(() => inspectAgentFailure(attemptOut.reason, attemptOut.thread)),
          );
          const inspection: FailureInspectionResult =
            inspectionAttempt.outcome === "done"
              ? inspectionAttempt.value
              : {
                  failFast: detectRefusalText(attemptOut.reason),
                  kind: detectRefusalText(attemptOut.reason) ? "refusal" : "other",
                  detail: compactOneLine(attemptOut.reason),
                };

          if (inspection.failFast && (inspection.kind === "refusal" || inspection.kind === "empty_output")) {
            const downgraded = yield* trySafeguardDowngrade(
              currentModel,
              inspection.kind,
              inspection.detail,
              childThreadRef,
            );
            if (downgraded) {
              currentModel = downgraded;
              attempt += 1;
              continue;
            }
            return yield* stopOnRefusal(
              currentModel,
              inspection.kind,
              inspection.detail,
              childThreadRef,
            );
          }

          const failureReason = inspection.detail || attemptOut.reason;
          yield* notifyEvent(`${stepName}/fail-notify`, {
            level: "gate",
            desktopTitle: `T3 Flow Failed · ${payload.title}`,
            desktopBody: `Node ${opts.node.id} failed (attempt #${attempt}): ${failureReason}`,
            statusLine: `FAILED \`${opts.node.id}\` (attempt #${attempt}): ${failureReason}`,
            threadMessage: [
              "[dynamic-flow event: node-failed]",
              `Run: ${run.id} (${payload.title})`,
              `Node: ${opts.node.id} (${opts.node.action}, attempt #${attempt})`,
              `Reason: ${failureReason}`,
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
              reason: failureReason,
              childThread: childThreadRef,
            },
            timeout: "2 days",
          });

          if (Option.isNone(decision) || decision.value.choice === "stop") {
            return yield* stop(`Node ${opts.node.id} failed and stopped: ${failureReason}`);
          }
          if (decision.value.choice === "skip") {
            return {
              stepName,
              skipped: true,
              model: currentModel,
              skipReason: decision.value.reason,
              failReason: failureReason,
              blockedArtifacts: undefined as ReadonlyArray<string> | undefined,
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
      councilSeatIndex?: number,
    ) =>
      Effect.gen(function* () {
        const model = resolveModel(
          node,
          modelsState,
          lastImplementerInstanceId,
          payload.defaultUltracode,
          councilSeatIndex,
          activeDowngrades,
        );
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

        const finalInstanceId = ran.model?.instanceId ?? model.instanceId;
        if (ran.skipped) {
          return {
            id: node.id,
            action: node.action,
            instanceId: finalInstanceId,
            value: {
              status: "done" as const,
              summary: ran.skipReason
                ? `Skipped by user (${ran.failReason}). Note: ${ran.skipReason}`
                : `Skipped by user (${ran.failReason}).`,
              ...(ran.blockedArtifacts?.length ? { artifacts: ran.blockedArtifacts } : {}),
            },
          };
        }

        const value = yield* maybeSpillNodeOutput(ran.stepName, ran.value);
        return { id: node.id, action: node.action, instanceId: finalInstanceId, value };
      });

    const assignCouncilSeats = (
      nodes: ReadonlyArray<NodeInput>,
    ): Array<number | undefined> => {
      const prof =
        modelsState.config.profiles[modelsState.activeProfile] ??
        modelsState.config.profiles.multi ??
        BUILTIN_FLOW_MODELS.profiles.multi;
      const roleCounters: Record<string, number> = {};
      return nodes.map((node) => {
        if (node.model || node.preset || node.councilSeat !== undefined) return undefined;
        const effectiveRole = resolveEffectiveRole(node, modelsState.config);
        const route = node.role
          ? (prof.roles[node.role] ?? prof.actions?.[node.action])
          : (prof.actions?.[node.action] ?? prof.roles[effectiveRole]);
        const hasCouncil =
          (route?.council && route.council.length > 0) ||
          (effectiveRole === "researcher" && prof.council && prof.council.length > 0);
        if (!hasCouncil) return undefined;
        const seat = roleCounters[effectiveRole] ?? 0;
        roleCounters[effectiveRole] = seat + 1;
        return seat;
      });
    };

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
        const councilSeats = assignCouncilSeats(stage.nodes);
        if (stage.mode === "parallel" && stage.nodes.length > 1) {
          const concurrency = stage.concurrency ?? stage.nodes.length;
          const outputs = yield* Effect.all(
            stage.nodes.map((node, idx) =>
              runNode(`${prefix}/${node.id}`, node, undefined, councilSeats[idx]),
            ),
            { concurrency },
          );
          const blocked: Array<string> = [];
          for (const out of outputs) {
            results[out.id] = out.value;
            recordMilestoneNode(out.id);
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
        for (let idx = 0; idx < stage.nodes.length; idx++) {
          const node = stage.nodes[idx];
          const out = yield* runNode(`${prefix}/${node.id}`, node, undefined, councilSeats[idx]);
          results[out.id] = out.value;
          recordMilestoneNode(out.id);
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

    const queue: Array<{ prefix: string; stage: StageInput; expandDepth: number }> =
      payload.stages.map((stage, si) => ({
        prefix: `s${si}`,
        stage,
        expandDepth: 0,
      }));

    while (queue.length > 0) {
      const current = queue.shift()!;
      const { prefix, stage, expandDepth } = current;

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

      if (stage.kind === "milestone") {
        const milestoneTitle = stage.title ?? stage.id;
        const sourceIds =
          stage.inputsFrom && stage.inputsFrom.length > 0 ? stage.inputsFrom : [...milestoneNodeIds];
        const prior = selectInputs(results, sourceIds);
        milestoneNodeIds.length = 0;

        const artifactSet = new Set<string>();
        const nodeLines: Array<string> = [];
        for (const [id, res] of prior) {
          for (const art of res.artifacts ?? []) artifactSet.add(art);
          const oneLine = res.summary.replace(/\s+/g, " ").trim().slice(0, 220);
          nodeLines.push(`- ${id} [${res.status}]: ${oneLine}`);
        }
        const artifactPaths = [...artifactSet];
        const nextStage = queue[0]?.stage;
        const nextLabel =
          stage.nextTitle ?? (nextStage ? (nextStage.title ?? nextStage.id) : undefined);

        const milestoneSummary = [
          stage.summary,
          nodeLines.length > 0 ? nodeLines.join("\n") : undefined,
          nextLabel ? `Auto-advancing to: ${nextLabel}` : "Final milestone reached.",
        ]
          .filter(Boolean)
          .join("\n");

        results[stage.id] = {
          status: "done",
          summary: milestoneSummary,
          ...(artifactPaths.length > 0 ? { artifacts: artifactPaths } : {}),
        };

        yield* notifyEvent(`${prefix}/milestone-notify-${stage.id}`, {
          level: "milestone",
          desktopTitle: `T3 Flow Milestone · ${payload.title}`,
          desktopBody: nextLabel
            ? `${milestoneTitle} done → advancing to ${nextLabel}`
            : `${milestoneTitle} done`,
          statusLine: `MILESTONE \`${stage.id}\` (${milestoneTitle})${nextLabel ? ` -> ${nextLabel}` : ""}`,
          threadMessage: [
            "[dynamic-flow event: milestone-done]",
            `Run: ${run.id} (${payload.title})`,
            `Milestone: ${milestoneTitle} (${stage.id})`,
            nextLabel ? `Next (auto-advancing now): ${nextLabel}` : "Next: final wrap-up",
            stage.summary ? `Note: ${stage.summary}` : "",
            nodeLines.length > 0 ? `Completed nodes:\n${nodeLines.join("\n").slice(0, 3_000)}` : "",
            artifactPaths.length > 0 ? `Artifacts: ${artifactPaths.join(", ")}` : "",
            `Status log: ${join(runDir, "status.md")}`,
            "",
            "Relay a concise milestone progress update to the user (what landed + key artifacts) and note that auto-copilot is automatically advancing to the next milestone. Do not stop the run or start extra work.",
          ]
            .filter(Boolean)
            .join("\n"),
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
        if (expandDepth >= MAX_EXPAND_DEPTH) {
          return yield* stop(
            `Stage ${stage.id} exceeded max expand nesting depth (${MAX_EXPAND_DEPTH})`,
          );
        }
        const planner = stage.planner;
        const model = resolveModel(
          planner,
          modelsState,
          lastImplementerInstanceId,
          payload.defaultUltracode,
          undefined,
          activeDowngrades,
        );
        const expandExtra = [
          "Return structured JSON matching ExpandOutput:",
          '- status: "done" | "blocked"',
          `- summary: concise synthesis of decisions, trade-offs, and chosen direction (keep <= ${INLINE_SUMMARY_CAP} characters)`,
          `- If your synthesis is long, write the full plan to \`${join(runDir, `${sanitizeSegment(planner.id)}.md`)}\` and reference that path in \`summary\` and downstream node tasks.`,
          "- nextStages: ordered array of stages to execute next. Each stage can be one of 5 kinds:",
          '  1. `kind: "agents"` (default if omitted): `{ id, kind: "agents", mode: "serial" | "parallel", concurrency?, nodes: [{ id, action, role?, lenses?, task, inputsFrom?, preset?, effort?, ultracode?, workspace?: "root" | "worktree", timeout? }] }`',
          '  2. `kind: "loop"`: `{ id, kind: "loop", maxRounds?: 2..3, checks: [verify/review nodes], fix: fix node }` — bounded convergence loop for `verify/review <=> fix` so QA never spins forever.',
          '  3. `kind: "milestone"`: `{ id, kind: "milestone", title, summary?, nextTitle?, inputsFrom? }` — auto-copilot forward checkpoint: pushes a concise progress report back to the main thread and immediately advances to the next stage without pausing.',
          '  4. `kind: "expand"`: `{ id, kind: "expand", planner: {...}, confirm?: false, askTitle? }` — just-in-time planning for a subsequent milestone against the updated repo (set `confirm: false` when the user already approved the multi-milestone roadmap).',
          '  5. `kind: "ask"`: `{ id, kind: "ask", title, choices?, inputsFrom? }` — pause only for genuine unresolved product/architecture decisions.',
          'Prefer setting `role` (`explorer`, `worker`, `verifier`, `planner`, `reviewer`, `migrator`, `researcher`, `hard-case`) so the active model profile selects the right model and effort automatically (use `worker` for normal scoped coding, `migrator` for large multi-file refactors, `researcher` + `action: "research"` only for 3-Model Research Council stages where 3 parallel nodes automatically map to the 3 council seats at `xhigh` effort, `hard-case` for deepest reasoning; omit `preset` and `effort` unless an explicit override is requested). For multi-milestone roadmaps, structure each milestone as its own implementation/expand stage + bounded `loop` + `milestone` checkpoint so auto-copilot reports each milestone and advances automatically. Use `workspace: "worktree"` for parallel code-editing nodes. Leave `ultracode` omitted/false unless specifically requested. Keep node ids unique across the run.',
        ].join("\n");

        const planStepName = `${prefix}/expand-plan-${stage.id}`;
        const plannedRun = yield* runAgentWithRecovery<{
          status: "done" | "blocked";
          summary: string;
          nextStages: ReadonlyArray<ExpandedStageInput>;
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
        recordMilestoneNode(planner.id);
        if (plannedValue.status === "blocked") {
          return yield* stop(`Blocked at expand ${stage.id}: ${storedPlan.summary}`);
        }

        let nextStages: Array<StageInput> = plannedValue.nextStages.map(normalizeExpandedStage);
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

          const preview = nextStages.map((es) =>
            summarizeStagePreview(es, payload.defaultUltracode),
          );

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
            nextStages = nextStages.map(applyUltracodeToStage);
          }
          if (answer.value.reason) {
            results[planner.id] = {
              ...storedPlan,
              summary: `${storedPlan.summary}\n\nUser approval note: ${answer.value.reason}`,
            };
          }
        }

        const expandedItems = nextStages.map((es, ei) => ({
          prefix: `${prefix}/e${ei}`,
          stage: es,
          expandDepth: expandDepth + 1,
        }));
        queue.unshift(...expandedItems);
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
            recordMilestoneNode(out.id);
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
          recordMilestoneNode(fix.id);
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
