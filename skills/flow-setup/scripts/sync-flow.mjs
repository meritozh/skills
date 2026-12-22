#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  renameSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ASSETS_DIR = resolve(__dirname, "..", "assets");

function parseArgs(argv) {
  const opts = {
    workflow: false,
    config: false,
    roles: false,
    resetConfig: false,
    mergeConfig: false,
    dryRun: false,
    check: false,
    project: null,
    configPath: null,
    harnesses: null,
    help: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") opts.help = true;
    else if (arg === "--all") {
      opts.workflow = true;
      opts.config = true;
      opts.roles = true;
    } else if (arg === "--workflow") opts.workflow = true;
    else if (arg === "--config") opts.config = true;
    else if (arg === "--roles") opts.roles = true;
    else if (arg === "--reset-config") {
      opts.config = true;
      opts.resetConfig = true;
    } else if (arg === "--merge-config") {
      opts.config = true;
      opts.mergeConfig = true;
    } else if (arg === "--dry-run") opts.dryRun = true;
    else if (arg === "--check") opts.check = true;
    else if (arg === "--project") opts.project = resolve(argv[++i] ?? ".");
    else if (arg === "--config-path") opts.configPath = resolve(argv[++i] ?? "");
    else if (arg === "--harness") {
      const val = argv[++i] ?? "";
      opts.harnesses = (opts.harnesses ?? []).concat(
        val
          .split(",")
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean),
      );
      opts.roles = true;
    } else {
      console.error(`Unknown argument: ${arg}`);
      process.exit(2);
    }
  }

  if (!opts.workflow && !opts.config && !opts.roles && !opts.check) {
    opts.workflow = !opts.project;
    opts.config = !opts.project;
    opts.roles = true;
  }
  if (!opts.harnesses || opts.harnesses.length === 0) {
    opts.harnesses = ["claude", "codex", "antigravity"];
  }
  return opts;
}

function printHelp() {
  console.log(`Usage: node sync-flow.mjs [options]

Sync T3 dynamic-flow runner, flexible model mapping config (~/.t3/flow-models.json),
and identical subagent roles across Claude Code, Codex, and Antigravity.

Options:
  --all                 Sync workflow runner, flow-models.json, and all harness roles (default)
  --workflow            Install/update dynamic-flow.ts into $T3CODE_WORKFLOWS or ~/.t3/workflows
  --config              Initialize ~/.t3/flow-models.json if missing (preserves user edits)
  --merge-config        Add missing default presets/profiles/harnessRoles into flow-models.json
  --reset-config        Overwrite flow-models.json with bundled defaults
  --roles               Generate and install subagent roles into harnesses
  --harness <list>      Comma-separated harnesses: claude,codex,antigravity
  --project <dir>       Install roles into project-scoped .claude/.codex/.agents directories
  --config-path <path>  Override global flow-models.json path
  --dry-run             Print planned actions without writing files
  --check               Validate installed Claude agents and T3 workflow readiness
  -h, --help            Show this help message`);
}

function writeAtomic(targetPath, content, dryRun) {
  const dir = dirname(targetPath);
  const exists = existsSync(targetPath);
  if (exists) {
    const current = readFileSync(targetPath, "utf8");
    if (current === content) return "up-to-date";
  }
  if (dryRun) return exists ? "would-update" : "would-install";
  mkdirSync(dir, { recursive: true });
  const tmpPath = join(dir, `.${targetPath.split("/").pop()}.tmp-${process.pid}`);
  writeFileSync(tmpPath, content, "utf8");
  renameSync(tmpPath, targetPath);
  return exists ? "updated" : "installed";
}

function deepMergeDefaults(userObj, defaultsObj) {
  if (Array.isArray(defaultsObj)) return userObj !== undefined ? userObj : [...defaultsObj];
  if (defaultsObj && typeof defaultsObj === "object") {
    const out = userObj && typeof userObj === "object" ? { ...userObj } : {};
    for (const [key, defVal] of Object.entries(defaultsObj)) {
      if (!(key in out)) {
        out[key] = deepMergeDefaults(undefined, defVal);
      } else if (
        defVal &&
        typeof defVal === "object" &&
        !Array.isArray(defVal) &&
        out[key] &&
        typeof out[key] === "object" &&
        !Array.isArray(out[key])
      ) {
        out[key] = deepMergeDefaults(out[key], defVal);
      }
    }
    return out;
  }
  return userObj !== undefined ? userObj : defaultsObj;
}

function yamlString(str) {
  return JSON.stringify(String(str));
}

function tomlBasicString(str) {
  return JSON.stringify(String(str));
}

function tomlMultilineString(str) {
  const escaped = String(str).replace(/\\/g, "\\\\").replace(/"""/g, '\\"\\"\\"');
  return `"""\n${escaped}\n"""`;
}

function renderClaudeRole(role, override = {}) {
  const model = override.model ?? "inherit";
  const effort = override.effort ?? role.defaultEffort;
  const lines = [
    "---",
    `name: ${role.name}`,
    `description: ${yamlString(override.description ?? role.description)}`,
    `model: ${model}`,
    `effort: ${effort}`,
  ];
  const disallowed = override.disallowedTools ?? role.claudeDisallowedTools;
  if (Array.isArray(disallowed) && disallowed.length > 0) {
    lines.push(`disallowedTools: ${disallowed.join(", ")}`);
  }
  if (role.claudeColor) {
    lines.push(`color: ${role.claudeColor}`);
  }
  lines.push("---", "", "<!-- managed-by: flow-setup -->", role.instructions.trim(), "");
  return lines.join("\n");
}

function renderCodexRole(role, override = {}) {
  const effort = override.effort ?? role.defaultEffort;
  const lines = [
    "# managed-by: flow-setup",
    `name = ${tomlBasicString(role.name)}`,
    `description = ${tomlBasicString(override.description ?? role.description)}`,
  ];
  if (override.model && override.model !== "inherit") {
    lines.push(`model = ${tomlBasicString(override.model)}`);
  }
  lines.push(
    `model_reasoning_effort = ${tomlBasicString(effort)}`,
    `developer_instructions = ${tomlMultilineString(role.instructions.trim())}`,
    "",
  );
  return lines.join("\n");
}

function renderAntigravityRole(role, override = {}) {
  const model = override.model ?? (role.defaultEffort === "low" ? "flash" : "inherit");
  const lines = [
    "---",
    `name: ${role.name}`,
    `description: ${yamlString(override.description ?? role.description)}`,
    "subagent: true",
    "mainAgent: false",
    `model: ${model}`,
    "---",
    "",
    "<!-- managed-by: flow-setup -->",
    role.instructions.trim(),
    "",
  ];
  return lines.join("\n");
}

function ensureT3AntigravityAgentsSymlink(globalAgentsDir, dryRun) {
  const providersRoot = join(homedir(), ".t3", "userdata", "providers", "antigravity");
  if (!existsSync(providersRoot)) return [];
  const results = [];
  for (const entry of readdirSync(providersRoot, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const cfgDir = join(providersRoot, entry.name, "config");
    if (!existsSync(cfgDir)) continue;
    const linkPath = join(cfgDir, "agents");
    try {
      const stat = lstatSync(linkPath);
      if (stat.isSymbolicLink()) {
        const target = readlinkSync(linkPath);
        if (target === globalAgentsDir) {
          results.push({ path: linkPath, status: "up-to-date" });
          continue;
        }
      }
      results.push({ path: linkPath, status: "skipped-existing-non-matching" });
    } catch {
      if (dryRun) {
        results.push({ path: linkPath, status: `would-symlink -> ${globalAgentsDir}` });
      } else {
        mkdirSync(globalAgentsDir, { recursive: true });
        symlinkSync(globalAgentsDir, linkPath);
        results.push({ path: linkPath, status: `symlinked -> ${globalAgentsDir}` });
      }
    }
  }
  return results;
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    printHelp();
    return;
  }

  const home = homedir();
  const bundledWorkflowPath = join(ASSETS_DIR, "dynamic-flow.ts");
  const bundledModelsPath = join(ASSETS_DIR, "flow-models.json");
  const bundledRolesPath = join(ASSETS_DIR, "roles.json");

  const bundledModels = JSON.parse(readFileSync(bundledModelsPath, "utf8"));
  const bundledRoles = JSON.parse(readFileSync(bundledRolesPath, "utf8"));

  const globalConfigPath = opts.configPath || join(home, ".t3", "flow-models.json");

  // 1. Sync dynamic-flow.ts
  if (opts.workflow) {
    const workflowsDir = process.env.T3CODE_WORKFLOWS || join(home, ".t3", "workflows");
    const targetWorkflow = join(workflowsDir, "dynamic-flow.ts");
    const content = readFileSync(bundledWorkflowPath, "utf8");
    const state = writeAtomic(targetWorkflow, content, opts.dryRun);
    console.log(`[workflow] ${targetWorkflow}: ${state}`);
  }

  // 2. Sync flow-models.json
  if (opts.config) {
    const exists = existsSync(globalConfigPath);
    if (!exists || opts.resetConfig) {
      const state = writeAtomic(
        globalConfigPath,
        JSON.stringify(bundledModels, null, 2) + "\n",
        opts.dryRun,
      );
      console.log(`[config]   ${globalConfigPath}: ${state}`);
    } else if (opts.mergeConfig) {
      const existing = JSON.parse(readFileSync(globalConfigPath, "utf8"));
      const merged = deepMergeDefaults(existing, bundledModels);
      const state = writeAtomic(
        globalConfigPath,
        JSON.stringify(merged, null, 2) + "\n",
        opts.dryRun,
      );
      console.log(`[config]   ${globalConfigPath}: ${state} (merged new defaults)`);
    } else {
      console.log(`[config]   ${globalConfigPath}: kept-existing (use --merge-config to add new defaults)`);
    }
  }

  // Resolve effective harnessRoles config (bundled < global < project)
  let effectiveConfig = bundledModels;
  if (existsSync(globalConfigPath)) {
    try {
      const userCfg = JSON.parse(readFileSync(globalConfigPath, "utf8"));
      effectiveConfig = deepMergeDefaults(userCfg, bundledModels);
    } catch (err) {
      console.warn(`[warn] Could not parse ${globalConfigPath}, using bundled defaults: ${err.message}`);
    }
  }
  if (opts.project) {
    const projCfgPath = join(opts.project, ".t3", "flow-models.json");
    if (existsSync(projCfgPath)) {
      try {
        const projCfg = JSON.parse(readFileSync(projCfgPath, "utf8"));
        effectiveConfig = deepMergeDefaults(projCfg, effectiveConfig);
      } catch (err) {
        console.warn(`[warn] Could not parse ${projCfgPath}: ${err.message}`);
      }
    }
  }

  const harnessOverrides = effectiveConfig.harnessRoles ?? {};

  // 3. Sync harness subagent roles
  const claudeAgentsDir = opts.project
    ? join(opts.project, ".claude", "agents")
    : join(home, ".claude", "agents");
  const codexAgentsDir = opts.project
    ? join(opts.project, ".codex", "agents")
    : join(home, ".codex", "agents");
  const agyAgentsDir = opts.project
    ? join(opts.project, ".agents", "agents")
    : join(home, ".gemini", "config", "agents");

  if (opts.roles) {
    for (const harness of opts.harnesses) {
      if (harness === "claude") {
        for (const role of bundledRoles.roles) {
          const override = harnessOverrides.claude?.[role.name] ?? {};
          const filePath = join(claudeAgentsDir, `${role.name}.md`);
          const state = writeAtomic(filePath, renderClaudeRole(role, override), opts.dryRun);
          console.log(`[claude]   ${filePath}: ${state}`);
        }
      } else if (harness === "codex") {
        for (const role of bundledRoles.roles) {
          const override = harnessOverrides.codex?.[role.name] ?? {};
          const filePath = join(codexAgentsDir, `${role.name}.toml`);
          const state = writeAtomic(filePath, renderCodexRole(role, override), opts.dryRun);
          console.log(`[codex]    ${filePath}: ${state}`);
        }
      } else if (harness === "antigravity") {
        for (const role of bundledRoles.roles) {
          const override = harnessOverrides.antigravity?.[role.name] ?? {};
          const filePath = join(agyAgentsDir, `${role.name}.md`);
          const state = writeAtomic(filePath, renderAntigravityRole(role, override), opts.dryRun);
          console.log(`[agy]      ${filePath}: ${state}`);
        }
        if (!opts.project) {
          const links = ensureT3AntigravityAgentsSymlink(agyAgentsDir, opts.dryRun);
          for (const l of links) {
            console.log(`[agy-t3]   ${l.path}: ${l.status}`);
          }
        }
      } else {
        console.warn(`[warn] Unknown harness "${harness}" (expected: claude, codex, antigravity)`);
      }
    }
  }

  // 4. Optional readiness & schema checks
  if (opts.check && !opts.dryRun) {
    if (existsSync(claudeAgentsDir)) {
      const res = spawnSync("claude", ["plugin", "validate", claudeAgentsDir], {
        encoding: "utf8",
      });
      if (res.error) {
        console.log(`[check]    claude validate skipped (${res.error.message})`);
      } else {
        const summary = (res.stdout || res.stderr || "").trim().split("\n").slice(-2).join(" | ");
        console.log(`[check]    claude validate (code=${res.status}): ${summary}`);
      }
    }
    const t3Res = spawnSync("t3", ["workflow", "list"], { encoding: "utf8" });
    if (t3Res.error) {
      console.log(`[check]    t3 workflow list skipped (${t3Res.error.message})`);
    } else {
      const count = (t3Res.stdout || "")
        .trim()
        .split("\n")
        .filter(Boolean).length;
      console.log(
        `[check]    t3 workflow list (code=${t3Res.status}): ${t3Res.status === 0 ? `ready (${count} run(s) recorded)` : (t3Res.stderr || t3Res.stdout).trim()}`,
      );
    }
  }
}

main();
