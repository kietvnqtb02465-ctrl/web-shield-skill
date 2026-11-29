import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { runRecon } from "../skills/web-shield/scripts/recon.mjs";
import { runShield } from "../skills/web-shield/scripts/shield.mjs";
import { runVerify } from "../skills/web-shield/scripts/verify.mjs";
import { generateDomainLockScript, verifyDomainMatch } from "../skills/web-shield/scripts/lib/domain-lock.mjs";
import { decryptBufferForDomain, encryptBufferForDomain } from "../skills/web-shield/scripts/lib/asset-vault.mjs";
import { isFrameworkRuntimeChunk } from "../skills/web-shield/scripts/lib/js-transform.mjs";
import { installSkill } from "../scripts/install.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEMO_DIR = path.resolve(__dirname, "..", "examples", "demo-site");

test("1. Recon accurately inventories Vite build, source maps, and vaultable assets", () => {
  const report = runRecon(DEMO_DIR);
  assert.equal(report.framework, "vite");
  assert.equal(report.htmlFiles.length, 1);
  assert.equal(report.jsFiles.length, 1);
  assert.equal(report.cssFiles.length, 1);
  assert.equal(report.sourceMaps.length, 2);
  assert.equal(report.vaultableAssets.length, 2);
  assert.equal(report.recommendedMode, "strict");
});

test("2. Polymorphic Domain-Lock matches wildcards and leaks zero plain-text domain strings", () => {
  const allowed = ["studio.example.com", "*.preview.example.com"];
  assert.equal(verifyDomainMatch("studio.example.com", allowed), true);
  assert.equal(verifyDomainMatch("v2.preview.example.com", allowed), true);
  assert.equal(verifyDomainMatch("preview.example.com", allowed), true);
  assert.equal(verifyDomainMatch("evil-studio.example.com", allowed), false);

  const script = generateDomainLockScript({ domains: allowed, action: "blank" });
  assert.ok(script.length > 100);
  assert.equal(script.includes("studio.example.com"), false, "Plaintext domain must not appear in bundle");
  assert.equal(script.includes("preview.example.com"), false, "Plaintext wildcard domain must not appear");
});

test("3. Domain-Bound AES-256-GCM Asset Vault decrypts on valid domain and rejects wrong domain", () => {
  const sample = Buffer.from(JSON.stringify({ secretMesh: "orbital-v3", vertices: 65536 }), "utf8");
  const salt = "a1b2c3d4e5f60718293a4b5c6d7e8f90";

  const ciphertext = encryptBufferForDomain(sample, salt, "showcase.studio.io");
  assert.notDeepEqual(ciphertext, sample);
  assert.equal(ciphertext.includes(Buffer.from("orbital-v3")), false);

  // Authorized hostname succeeds with 100% byte identity
  const decrypted = decryptBufferForDomain(ciphertext, salt, "showcase.studio.io");
  assert.deepEqual(decrypted, sample);

  // Unauthorized hostname fails AES-GCM authentication tag verification
  assert.throws(
    () => decryptBufferForDomain(ciphertext, salt, "stolen-mirror.xyz"),
    /Unsupported state or unable to authenticate data/
  );
});

test("4. Hydration safety guard skips Next.js framework/webpack runtime chunks", () => {
  assert.equal(isFrameworkRuntimeChunk("/out/_next/static/chunks/framework-89f0a1.js"), true);
  assert.equal(isFrameworkRuntimeChunk("/out/_next/static/chunks/webpack-12ab34.js"), true);
  assert.equal(isFrameworkRuntimeChunk("/dist/assets/index-a1b2c3d4.js"), false);
});

test("5. End-to-End Balanced & Strict Shield + VM Verification Suite", () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "web-shield-test-"));
  try {
    const balancedOut = path.join(tmpRoot, "dist-balanced");
    const resBalanced = runShield({
      inputDir: DEMO_DIR,
      outputDir: balancedOut,
      domains: ["app.acme.dev", "*.acme.dev"],
      mode: "balanced",
    });
    assert.equal(resBalanced.removedSourceMaps, 2);
    assert.equal(resBalanced.vaultedAssets, 0);

    const verBalanced = runVerify(balancedOut, { expectedDomain: "app.acme.dev" });
    assert.equal(verBalanced.passed, true, `Balanced verify issues: ${verBalanced.issues.join("; ")}`);

    const strictOut = path.join(tmpRoot, "dist-strict");
    const resStrict = runShield({
      inputDir: DEMO_DIR,
      outputDir: strictOut,
      domains: ["demo.acme.dev"],
      mode: "strict",
      allowLocal: true,
      antiBot: true,
    });
    assert.equal(resStrict.removedSourceMaps, 2);
    assert.equal(resStrict.vaultedAssets, 2);
    assert.equal(fs.existsSync(path.join(strictOut, "scene-config.json")), false);
    assert.equal(fs.existsSync(path.join(strictOut, "scene-config.json.vlt")), true);
    assert.equal(fs.existsSync(path.join(strictOut, "models", "hero.glb")), false);
    assert.equal(fs.existsSync(path.join(strictOut, "models", "hero.glb.vlt")), true);

    // Ensure debugger and console.log were stripped in strict mode
    const hardenedJs = fs.readFileSync(path.join(strictOut, "assets", "index-a1b2c3d4.js"), "utf8");
    assert.equal(hardenedJs.includes("debugger"), false);
    assert.equal(hardenedJs.includes("console.log"), false);
    assert.equal(hardenedJs.includes("sourceMappingURL"), false);

    const verStrict = runVerify(strictOut, { expectedDomain: "demo.acme.dev" });
    assert.equal(verStrict.passed, true, `Strict verify issues: ${verStrict.issues.join("; ")}`);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test("6. Multi-agent installer deploys skill cleanly across Antigravity, Codex, Claude, Cursor, OpenCode, Windsurf", () => {
  const tmpProj = fs.mkdtempSync(path.join(os.tmpdir(), "web-shield-agents-"));
  try {
    const installed = installSkill({
      agents: ["antigravity", "codex", "claude", "cursor", "opencode", "windsurf", "copilot"],
      projectDir: tmpProj,
      isGlobal: false,
    });
    assert.equal(installed.length, 7);
    assert.equal(fs.existsSync(path.join(tmpProj, ".agents", "skills", "web-shield", "SKILL.md")), true);
    assert.equal(fs.existsSync(path.join(tmpProj, ".claude", "skills", "web-shield", "SKILL.md")), true);
    assert.equal(fs.existsSync(path.join(tmpProj, ".opencode", "skills", "web-shield", "SKILL.md")), true);
    assert.equal(fs.existsSync(path.join(tmpProj, ".windsurf", "skills", "web-shield", "SKILL.md")), true);
    assert.equal(fs.existsSync(path.join(tmpProj, ".github", "skills", "web-shield", "SKILL.md")), true);
  } finally {
    fs.rmSync(tmpProj, { recursive: true, force: true });
  }
});
