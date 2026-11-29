#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const watchdog = setTimeout(() => process.exit(124), 30000);
watchdog.unref();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const SKILL_DIR = path.join(ROOT, "skills", "web-shield");
const SKILL_MD = path.join(SKILL_DIR, "SKILL.md");

let errors = [];

function check(cond, msg) {
  if (!cond) errors.push(msg);
}

try {
  check(fs.existsSync(SKILL_MD), "Missing skills/web-shield/SKILL.md");

  const raw = fs.readFileSync(SKILL_MD, "utf8");
  const fmMatch = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  check(Boolean(fmMatch), "SKILL.md must begin with YAML frontmatter (--- ... ---)");

  if (fmMatch) {
    const fm = fmMatch[1];
    check(/^name:\s*web-shield\s*$/m.test(fm), "SKILL.md frontmatter must declare 'name: web-shield'");
    check(/^description:\s*/m.test(fm), "SKILL.md frontmatter must declare 'description'");
  }

  // Validate all relative markdown links inside SKILL.md
  const linkRegex = /\[[^\]]+\]\((\.\/[^)]+)\)/g;
  let m;
  while ((m = linkRegex.exec(raw)) !== null) {
    const target = path.resolve(SKILL_DIR, m[1]);
    check(fs.existsSync(target), `Broken relative link in SKILL.md: ${m[1]} -> ${target}`);
  }

  // Validate JSON manifests for Antigravity, Claude Code, and npm
  for (const relJson of [
    "package.json",
    "plugin.json",
    ".claude-plugin/plugin.json",
    ".claude-plugin/marketplace.json",
  ]) {
    const full = path.join(ROOT, relJson);
    check(fs.existsSync(full), `Missing manifest: ${relJson}`);
    if (fs.existsSync(full)) {
      const parsed = JSON.parse(fs.readFileSync(full, "utf8"));
      check(Boolean(parsed.name), `Manifest ${relJson} missing 'name' field`);
    }
  }

  const pluginMeta = JSON.parse(fs.readFileSync(path.join(ROOT, "plugin.json"), "utf8"));
  check(fs.existsSync(path.join(ROOT, pluginMeta.logo)), `Missing logo referenced in plugin.json: ${pluginMeta.logo}`);

  // Enforce modular file size (<250 lines per .mjs script)
  function checkLineLimits(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === ".git" || entry.name === "node_modules") continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) checkLineLimits(full);
      else if (entry.name.endsWith(".mjs")) {
        const lines = fs.readFileSync(full, "utf8").split(/\r?\n/).length;
        check(lines <= 250, `File exceeds 250-line modular limit (${lines} lines): ${path.relative(ROOT, full)}`);
      }
    }
  }
  checkLineLimits(ROOT);

  if (errors.length > 0) {
    console.error("Validation FAILED:");
    for (const e of errors) console.error(`  - ${e}`);
  } else {
    console.log("Validation PASSED: SKILL.md, relative links, multi-agent manifests, and modular line limits verified.");
  }
} catch (err) {
  errors.push(err.message);
  console.error(`Validation crashed: ${err.message}`);
} finally {
  clearTimeout(watchdog);
  process.exit(errors.length > 0 ? 1 : 0);
}
