#!/usr/bin/env node
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");
const SOURCE_SKILL_DIR = path.join(REPO_ROOT, "skills", "web-shield");

const HOME = os.homedir();
const XDG_CONFIG = process.env.XDG_CONFIG_HOME || path.join(HOME, ".config");

export const AGENT_TARGETS = {
  antigravity: { project: ".agents/skills", global: path.join(HOME, ".gemini", "antigravity", "skills") },
  codex: { project: ".agents/skills", global: path.join(HOME, ".agents", "skills") },
  claude: { project: ".claude/skills", global: path.join(HOME, ".claude", "skills") },
  "claude-code": { project: ".claude/skills", global: path.join(HOME, ".claude", "skills") },
  cursor: { project: ".agents/skills", global: path.join(HOME, ".cursor", "skills") },
  opencode: { project: ".opencode/skills", global: path.join(XDG_CONFIG, "opencode", "skills") },
  windsurf: { project: ".windsurf/skills", global: path.join(HOME, ".codeium", "windsurf", "skills") },
  copilot: { project: ".github/skills", global: path.join(HOME, ".copilot", "skills") },
  gemini: { project: ".gemini/skills", global: path.join(HOME, ".gemini", "skills") },
  cline: { project: ".agents/skills", global: path.join(HOME, ".agents", "skills") },
  roo: { project: ".roo/skills", global: path.join(HOME, ".roo", "skills") },
  kiro: { project: ".kiro/skills", global: path.join(HOME, ".kiro", "skills") },
  amp: { project: ".agents/skills", global: path.join(XDG_CONFIG, "agents", "skills") },
  universal: { project: ".agents/skills", global: path.join(HOME, ".agents", "skills") },
};

function copyDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dest, entry.name);
    if (entry.isDirectory()) copyDir(s, d);
    else fs.copyFileSync(s, d);
  }
}

export function installSkill({ agents = ["universal"], projectDir = "", isGlobal = false } = {}) {
  const installedPaths = [];
  for (const rawAgent of agents) {
    const key = rawAgent.toLowerCase();
    const spec = AGENT_TARGETS[key];
    if (!spec) {
      throw new Error(`Unknown agent "${rawAgent}". Run with --list-agents to view supported agents.`);
    }
    const baseSkillsDir = isGlobal
      ? spec.global
      : path.join(path.resolve(projectDir || process.cwd()), spec.project);
    const finalDest = path.join(baseSkillsDir, "web-shield");
    if (fs.existsSync(finalDest)) fs.rmSync(finalDest, { recursive: true, force: true });
    copyDir(SOURCE_SKILL_DIR, finalDest);
    installedPaths.push({ agent: key, path: finalDest });
  }
  return installedPaths;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const watchdog = setTimeout(() => process.exit(124), 60000);
  watchdog.unref();

  let exitCode = 0;
  try {
    const argv = process.argv.slice(2);
    if (argv.includes("--list-agents")) {
      console.log("Supported --agent targets:");
      for (const [id, paths] of Object.entries(AGENT_TARGETS)) {
        console.log(`  ${id.padEnd(14)} project: ${paths.project.padEnd(18)} global: ${paths.global}`);
      }
    } else {
      const agents = [];
      let projectDir = "";
      let isGlobal = false;
      for (let i = 0; i < argv.length; i++) {
        if (argv[i] === "--agent" || argv[i] === "-a") agents.push(argv[++i]);
        else if (argv[i] === "--project" || argv[i] === "-p") projectDir = argv[++i];
        else if (argv[i] === "--global" || argv[i] === "-g") isGlobal = true;
      }
      const results = installSkill({
        agents: agents.length > 0 ? agents : ["universal"],
        projectDir,
        isGlobal,
      });
      for (const r of results) {
        console.log(`Installed web-shield for [${r.agent}] -> ${r.path}`);
      }
    }
  } catch (err) {
    console.error(`[install] Error: ${err.message}`);
    exitCode = 1;
  } finally {
    clearTimeout(watchdog);
    process.exit(exitCode);
  }
}
